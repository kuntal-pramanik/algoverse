import { Injectable } from '@angular/core';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { OpResult, SegmentModel, TreeState } from '../models/tree';
import { bookend } from './binary-tree';

export const SEG_CODE = {
  build: [
    'build(node, l, r):',
    '  if l = r: tree[node] ← a[l]; return',
    '  m ← ⌊(l + r) / 2⌋',
    '  build(2·node, l, m); build(2·node+1, m+1, r)',
    '  tree[node] ← tree[2·node] + tree[2·node+1]',
  ],
  query: [
    'query(node, l, r, ql, qr):',
    '  if r < ql or l > qr: return 0          ▸ no overlap',
    '  if ql ≤ l and r ≤ qr: return tree[node] ▸ total overlap',
    '  m ← ⌊(l + r) / 2⌋                      ▸ partial overlap',
    '  return query(left…) + query(right…)',
  ],
  update: [
    'update(node, l, r, i, v):',
    '  if l = r: tree[node] ← v; return',
    '  m ← ⌊(l + r) / 2⌋',
    '  recurse into the half that contains i',
    '  tree[node] ← tree[2·node] + tree[2·node+1]',
  ],
};

export const SEG_SEED = [5, 8, 6, 3, 2, 7, 2, 6];
export const SEG_MAX = 16;

interface Seg {
  readonly idx: number;
  readonly l: number;
  readonly r: number;
  readonly kids: Seg[];
}

function shape(idx: number, l: number, r: number): Seg {
  if (l === r) return { idx, l, r, kids: [] };
  const m = Math.floor((l + r) / 2);
  return { idx, l, r, kids: [shape(2 * idx, l, m), shape(2 * idx + 1, m + 1, r)] };
}

type Result = OpResult<SegmentModel>;
type Vars = Record<string, VarValue>;

/** Sum segment tree: build, range query and point update. */
@Injectable({ providedIn: 'root' })
export class SegmentTreeEngine {
  seed(values: readonly number[] = SEG_SEED): SegmentModel {
    return this.buildRaw(values).model;
  }

  view(
    m: SegmentModel,
    marks = new Map<number, VisualState>(),
    known?: Set<number>,
    ptr: CellPointer[] = [],
    arrMarks = new Map<number, VisualState>(),
  ): TreeState {
    const n = m.values.length;
    const root = shape(1, 0, n - 1);
    const pos = layoutTree(
      root,
      (s) => s.kids,
      (s) => s.idx,
      { xGap: 50, yGap: 80 },
    );
    const nodes: GraphNodeDatum[] = [];
    const edges: GraphEdgeDatum[] = [];
    const walk = (s: Seg) => {
      const p = pos.get(s.idx)!;
      const has = !known || known.has(s.idx);
      nodes.push({
        id: s.idx,
        x: p.x,
        y: p.y,
        label: has ? String(m.tree[s.idx] ?? 0) : '?',
        badge: s.l === s.r ? `${s.l}` : `${s.l}..${s.r}`,
        state: marks.get(s.idx) ?? (has ? undefined : 'muted'),
      });
      for (const k of s.kids) {
        const st = marks.get(k.idx);
        edges.push({
          id: `e${k.idx}`,
          from: s.idx,
          to: k.idx,
          state: st === 'active' || st === 'found' || st === 'visited' ? 'active' : undefined,
        });
        walk(k);
      }
    };
    walk(root);
    nodes.sort((a, b) => Number(a.id) - Number(b.id));
    return {
      nodes,
      edges,
      rows: [
        {
          label: 'array a[]',
          cells: m.values.map((v, i) => ({ id: i, value: v, state: arrMarks.get(i) })),
          pointers: ptr,
        },
      ],
    };
  }

  build(values: readonly number[]): Result {
    const r = this.buildRaw(values);
    return bookend(
      r,
      `Goal: pre-compute sums so any range sum can be answered fast. Each node stores the sum of a segment [l..r]; the root covers the whole array and every node splits its segment in half for its two children.`,
      `Built ${r.frames.length ? 2 * values.length - 1 : 0} nodes. Root = ${r.model.tree[1]} = sum of the whole array. Build is O(n).`,
    );
  }

  private buildRaw(values: readonly number[]): Result {
    const n = values.length;
    const tree = new Array<number>(4 * n).fill(0);
    const known = new Set<number>();
    const rec = new FrameRecorder<TreeState>();
    const model = (): SegmentModel => ({ values: [...values], tree: [...tree] });
    const snap = (
      note: string,
      line: number,
      marks: Map<number, VisualState>,
      vars: Vars,
      arr: Map<number, VisualState> = new Map(),
    ) => rec.add({ state: this.view(model(), marks, new Set(known), [], arr), note, line, vars });
    const go = (idx: number, l: number, r: number) => {
      if (l === r) {
        tree[idx] = values[l];
        known.add(idx);
        snap(
          `Leaf [${l}] simply copies a[${l}] = ${values[l]}.`,
          1,
          new Map([[idx, 'new']]),
          { node: idx, l, r },
          new Map([[l, 'active']]),
        );
        return;
      }
      const m = Math.floor((l + r) / 2);
      snap(
        `Node ${idx} covers [${l}..${r}] – split at m = ⌊(${l}+${r})/2⌋ = ${m}.`,
        2,
        new Map([[idx, 'active']]),
        { node: idx, l, r, m },
      );
      go(2 * idx, l, m);
      go(2 * idx + 1, m + 1, r);
      tree[idx] = tree[2 * idx] + tree[2 * idx + 1];
      known.add(idx);
      snap(
        `Combine children: ${tree[2 * idx]} + ${tree[2 * idx + 1]} = ${tree[idx]} is the sum of [${l}..${r}].`,
        4,
        new Map<number, VisualState>([
          [idx, 'found'],
          [2 * idx, 'visited'],
          [2 * idx + 1, 'visited'],
        ]),
        { node: idx, l, r, sum: tree[idx] },
      );
    };
    go(1, 0, n - 1);
    return { frames: rec.frames(), model: model(), code: SEG_CODE.build, ok: true };
  }

  query(m: SegmentModel, ql: number, qr: number): Result {
    const rec = new FrameRecorder<TreeState>();
    const marks = new Map<number, VisualState>();
    const ptr: CellPointer[] = [
      { index: ql, label: 'ql', tone: 'pivot' },
      { index: qr, label: 'qr', tone: 'pivot' },
    ];
    const arr = new Map<number, VisualState>();
    for (let i = ql; i <= qr; i++) arr.set(i, 'compare');
    let visits = 0;
    const snap = (note: string, line: number, vars: Vars) =>
      rec.add({ state: this.view(m, new Map(marks), undefined, ptr, arr), note, line, vars });
    const go = (idx: number, l: number, r: number): number => {
      visits++;
      if (r < ql || l > qr) {
        marks.set(idx, 'muted');
        snap(
          `[${l}..${r}] lies completely outside [${ql}..${qr}] → no overlap, contributes 0. Skip the whole subtree.`,
          1,
          { node: idx, l, r, overlap: 'none' },
        );
        return 0;
      }
      if (ql <= l && r <= qr) {
        marks.set(idx, 'found');
        snap(
          `[${l}..${r}] is fully inside [${ql}..${qr}] → total overlap: use the stored sum ${m.tree[idx]} without going deeper.`,
          2,
          { node: idx, l, r, overlap: 'total', sum: m.tree[idx] },
        );
        return m.tree[idx];
      }
      marks.set(idx, 'active');
      const mid = Math.floor((l + r) / 2);
      snap(`[${l}..${r}] only partly overlaps [${ql}..${qr}] → ask both children.`, 3, {
        node: idx,
        l,
        r,
        overlap: 'partial',
        m: mid,
      });
      const a = go(2 * idx, l, mid);
      const b = go(2 * idx + 1, mid + 1, r);
      marks.set(idx, 'visited');
      snap(`Node ${idx}: left gives ${a}, right gives ${b} → return ${a + b}.`, 4, {
        node: idx,
        left: a,
        right: b,
        sum: a + b,
      });
      return a + b;
    };
    const total = go(1, 0, m.values.length - 1);
    const direct = m.values.slice(ql, qr + 1).reduce((s, v) => s + v, 0);
    return bookend(
      { frames: rec.frames(), model: m, code: SEG_CODE.query, ok: total === direct },
      `Goal: sum of a[${ql}..${qr}]. Instead of adding ${qr - ql + 1} numbers one by one, we combine a few pre-computed segment sums. Each node is either outside (ignore), fully inside (take it), or partial (split).`,
      `Sum of a[${ql}..${qr}] = ${total}, found by visiting only ${visits} nodes – O(log n).`,
    );
  }

  update(m: SegmentModel, index: number, value: number): Result {
    const values = [...m.values];
    const tree = [...m.tree];
    const rec = new FrameRecorder<TreeState>();
    const marks = new Map<number, VisualState>();
    const model = (): SegmentModel => ({ values: [...values], tree: [...tree] });
    const snap = (note: string, line: number, vars: Vars) =>
      rec.add({
        state: this.view(
          model(),
          new Map(marks),
          undefined,
          [{ index, label: 'i' }],
          new Map([[index, 'new']]),
        ),
        note,
        line,
        vars,
      });
    const old = values[index];
    values[index] = value;
    const go = (idx: number, l: number, r: number) => {
      if (l === r) {
        tree[idx] = value;
        marks.set(idx, 'new');
        snap(`Reached leaf [${l}]: set it to ${value} (was ${old}).`, 1, {
          node: idx,
          i: index,
          v: value,
        });
        return;
      }
      const mid = Math.floor((l + r) / 2);
      marks.set(idx, 'active');
      const left = index <= mid;
      snap(
        `Index ${index} ${left ? '≤' : '>'} m = ${mid} → it lives in the ${left ? 'left' : 'right'} half [${left ? `${l}..${mid}` : `${mid + 1}..${r}`}].`,
        3,
        { node: idx, l, r, m: mid },
      );
      if (left) go(2 * idx, l, mid);
      else go(2 * idx + 1, mid + 1, r);
      const before = tree[idx];
      tree[idx] = tree[2 * idx] + tree[2 * idx + 1];
      marks.set(idx, 'found');
      snap(
        `Recompute node ${idx} on the way back: ${tree[2 * idx]} + ${tree[2 * idx + 1]} = ${tree[idx]} (was ${before}).`,
        4,
        { node: idx, sum: tree[idx] },
      );
    };
    go(1, 0, values.length - 1);
    return bookend(
      { frames: rec.frames(), model: model(), code: SEG_CODE.update, ok: true },
      `Goal: change a[${index}] from ${old} to ${value}. Only the nodes whose segment contains index ${index} – one per level – need new sums.`,
      `Updated a[${index}] and ${Math.ceil(Math.log2(values.length)) + 1} sums on the path to the root – O(log n).`,
    );
  }
}
