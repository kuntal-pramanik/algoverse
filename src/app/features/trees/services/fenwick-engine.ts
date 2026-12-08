import { Injectable } from '@angular/core';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { FenwickModel, OpResult, TreeState } from '../models/tree';
import { bookend } from './binary-tree';

export const FENWICK_CODE = {
  build: [
    'bit[1..n] ← 0',
    'for i ← 1 to n: add(i, a[i])',
    'add(i, delta):',
    '  while i ≤ n',
    '    bit[i] ← bit[i] + delta',
    '    i ← i + (i & −i)        ▸ climb to the next range covering i',
  ],
  prefix: [
    'prefix(i):  sum ← 0',
    '  while i > 0',
    '    sum ← sum + bit[i]',
    '    i ← i − (i & −i)        ▸ drop the lowest set bit',
    '  return sum',
  ],
  range: [
    'rangeSum(l, r):',
    '  return prefix(r) − prefix(l − 1)',
    'prefix(i): while i > 0: sum += bit[i]; i −= i & −i',
  ],
  update: [
    'set(i, v):  delta ← v − a[i]; a[i] ← v',
    '  while i ≤ n',
    '    bit[i] ← bit[i] + delta',
    '    i ← i + (i & −i)',
  ],
};

export const FENWICK_SEED = [3, 2, -1, 6, 5, 4, -3, 3, 7, 2, 3];
export const FENWICK_MAX = 16;

type Result = OpResult<FenwickModel>;
type Vars = Record<string, VarValue>;

/** Lowest set bit of i (i & −i). */
export const lowbit = (i: number): number => i & -i;

/** i in binary, padded to the width needed for n. */
export const bin = (i: number, n: number): string =>
  i.toString(2).padStart(Math.max(1, n.toString(2).length), '0');

/** Naive reference used by specs: sum of a[1..i]. */
export const naivePrefix = (values: readonly number[], i: number): number =>
  values.slice(1, i + 1).reduce((s, v) => s + v, 0);

interface ViewOpts {
  readonly marks?: ReadonlyMap<number, VisualState>;
  readonly arr?: ReadonlyMap<number, VisualState>;
  readonly ptr?: readonly CellPointer[];
}

/** Fenwick (binary indexed) tree: build, prefix / range sums and point updates. */
@Injectable({ providedIn: 'root' })
export class FenwickEngine {
  seed(values: readonly number[] = FENWICK_SEED): FenwickModel {
    const n = values.length;
    const a = [0, ...values];
    const bit = new Array<number>(n + 1).fill(0);
    for (let i = 1; i <= n; i++) for (let j = i; j <= n; j += lowbit(j)) bit[j] += a[i];
    return { values: a, bit };
  }

  size(m: FenwickModel): number {
    return m.values.length - 1;
  }

  /**
   * Draws the implicit "query tree": parent(i) = i − lowbit(i), so every path to
   * the root 0 is exactly the chain of indices a prefix query visits.
   */
  view(m: FenwickModel, o: ViewOpts = {}): TreeState {
    const n = this.size(m);
    const kids = (j: number) => {
      const out: number[] = [];
      for (let k = j + 1; k <= n; k++) if (k - lowbit(k) === j) out.push(k);
      return out;
    };
    const pos = layoutTree(0, kids, (i) => i, { xGap: 52, yGap: 82 });
    const nodes: GraphNodeDatum[] = [];
    const edges: GraphEdgeDatum[] = [];
    for (let i = 0; i <= n; i++) {
      const p = pos.get(i)!;
      const st = o.marks?.get(i);
      nodes.push(
        i === 0
          ? { id: 0, x: p.x, y: p.y, label: '0', sub: 'root', shape: 'rect', state: st ?? 'muted' }
          : {
              id: i,
              x: p.x,
              y: p.y,
              label: String(m.bit[i]),
              badge: i - lowbit(i) + 1 === i ? `${i}` : `${i - lowbit(i) + 1}..${i}`,
              sub: `#${i} · ${bin(i, n)}`,
              state: st,
            },
      );
      if (i > 0) {
        const hot = st === 'active' || st === 'found' || st === 'new';
        edges.push({ id: `f${i}`, from: i - lowbit(i), to: i, state: hot ? 'active' : undefined });
      }
    }
    return {
      nodes,
      edges,
      rows: [
        {
          label: 'array a[1..n]',
          cells: m.values.slice(1).map((v, k) => ({
            id: `a${k + 1}`,
            value: v,
            caption: String(k + 1),
            state: o.arr?.get(k + 1),
          })),
          pointers: o.ptr,
        },
        {
          label: 'bit[1..n]  (each node above)',
          cells: m.bit.slice(1).map((v, k) => ({
            id: `b${k + 1}`,
            value: v,
            caption: String(k + 1),
            state: o.marks?.get(k + 1),
          })),
        },
      ],
    };
  }

  build(values: readonly number[]): Result {
    const n = values.length;
    const a = [0, ...values];
    const bit = new Array<number>(n + 1).fill(0);
    const rec = new FrameRecorder<TreeState>();
    const model = (): FenwickModel => ({ values: a, bit: [...bit] });
    const snap = (
      note: string,
      line: number,
      marks: Map<number, VisualState>,
      vars: Vars,
      arrIdx?: number,
    ) =>
      rec.add({
        state: this.view(model(), {
          marks,
          arr: arrIdx ? new Map([[arrIdx, 'active']]) : undefined,
          ptr: arrIdx ? [{ index: arrIdx - 1, label: 'i' }] : [],
        }),
        note,
        line,
        vars,
      });
    snap('Start with every bit[] cell at 0.', 0, new Map(), { n });
    for (let i = 1; i <= n; i++) {
      const path: number[] = [];
      for (let j = i; j <= n; j += lowbit(j)) {
        bit[j] += a[i];
        path.push(j);
        const next = j + lowbit(j);
        snap(
          `add a[${i}] = ${a[i]} to bit[${j}] (it covers ${j - lowbit(j) + 1}..${j}, which contains ${i}). Next: ${j} + lowbit(${j}) = ${j} + ${lowbit(j)} = ${next}${next > n ? ` > n, stop` : ''}.`,
          4,
          new Map<number, VisualState>([
            ...path.slice(0, -1).map<[number, VisualState]>((p) => [p, 'visited']),
            [j, 'new'],
          ]),
          { i, j, 'j (binary)': bin(j, n), 'lowbit(j)': lowbit(j), 'bit[j]': bit[j] },
          i,
        );
      }
    }
    const r: Result = { frames: rec.frames(), model: model(), code: FENWICK_CODE.build, ok: true };
    return bookend(
      r,
      'Goal: store partial sums so prefix sums need only O(log n) steps. Index i is responsible for the range ending at i whose length is lowbit(i) = i & −i, the value of its lowest set bit.',
      `Built bit[] for ${n} values. Each value touched at most ⌈log₂ ${n}⌉ + 1 cells.`,
    );
  }

  /** Records the prefix walk; returns the sum. */
  private walkPrefix(
    m: FenwickModel,
    i: number,
    snap: (note: string, line: number, marks: Map<number, VisualState>, vars: Vars) => void,
    marks: Map<number, VisualState>,
    tag = '',
  ): number {
    const n = this.size(m);
    let sum = 0;
    let j = i;
    while (j > 0) {
      sum += m.bit[j];
      marks.set(j, 'found');
      const next = j - lowbit(j);
      snap(
        `${tag}sum += bit[${j}] (= a[${j - lowbit(j) + 1}..${j}] = ${m.bit[j]}) → ${sum}. Drop the lowest bit: ${bin(j, n)} − ${bin(lowbit(j), n)} = ${bin(next, n)} → i = ${next}.`,
        2,
        new Map(marks),
        { i: j, 'i (binary)': bin(j, n), 'lowbit(i)': lowbit(j), sum },
      );
      j = next;
    }
    return sum;
  }

  prefix(m: FenwickModel, i: number): Result {
    const rec = new FrameRecorder<TreeState>();
    const arr = new Map<number, VisualState>();
    for (let k = 1; k <= i; k++) arr.set(k, 'compare');
    const snap = (note: string, line: number, marks: Map<number, VisualState>, vars: Vars) =>
      rec.add({
        state: this.view(m, { marks, arr, ptr: [{ index: i - 1, label: 'i' }] }),
        note,
        line,
        vars,
      });
    snap(`Find a[1] + … + a[${i}].`, 0, new Map(), { i, sum: 0 });
    const sum = i === 0 ? 0 : this.walkPrefix(m, i, snap, new Map());
    const steps = rec.length - 1;
    return bookend(
      {
        frames: rec.frames(),
        model: m,
        code: FENWICK_CODE.prefix,
        ok: sum === naivePrefix(m.values, i),
      },
      `Goal: prefix sum a[1..${i}]. Walk from i towards the root, adding each node's stored range and removing the lowest set bit each time – the ranges tile 1..${i} exactly.`,
      `prefix(${i}) = ${sum} using ${steps} cell${steps === 1 ? '' : 's'} – one per set bit of ${i} (${bin(i, this.size(m))}).`,
    );
  }

  range(m: FenwickModel, l: number, r: number): Result {
    const rec = new FrameRecorder<TreeState>();
    const arr = new Map<number, VisualState>();
    for (let k = l; k <= r; k++) arr.set(k, 'compare');
    const ptr: CellPointer[] = [
      { index: l - 1, label: 'l', tone: 'pivot' },
      { index: r - 1, label: 'r', tone: 'pivot' },
    ];
    const snap = (note: string, line: number, marks: Map<number, VisualState>, vars: Vars) =>
      rec.add({ state: this.view(m, { marks, arr, ptr }), note, line, vars });
    snap(`Range sum a[${l}..${r}] = prefix(${r}) − prefix(${l - 1}).`, 1, new Map(), { l, r });
    const right = this.walkPrefix(m, r, snap, new Map(), `prefix(${r}): `);
    const marks = new Map<number, VisualState>();
    const left =
      l - 1 > 0
        ? this.walkPrefix(
            m,
            l - 1,
            (n, ln, mk, v) => snap(n, ln, mk, { ...v, 'prefix(r)': right }),
            marks,
            `prefix(${l - 1}): `,
          )
        : 0;
    const total = right - left;
    snap(`${right} − ${left} = ${total}.`, 1, new Map(), {
      'prefix(r)': right,
      'prefix(l−1)': left,
      result: total,
    });
    const direct = m.values.slice(l, r + 1).reduce((s, v) => s + v, 0);
    return bookend(
      { frames: rec.frames(), model: m, code: FENWICK_CODE.range, ok: total === direct },
      `Goal: sum of a[${l}..${r}]. A Fenwick tree only stores prefixes, so take everything up to ${r} and subtract everything before ${l}.`,
      `Sum of a[${l}..${r}] = ${right} − ${left} = ${total}.`,
    );
  }

  update(m: FenwickModel, i: number, value: number): Result {
    const n = this.size(m);
    const values = [...m.values];
    const bit = [...m.bit];
    const delta = value - values[i];
    values[i] = value;
    const rec = new FrameRecorder<TreeState>();
    const marks = new Map<number, VisualState>();
    const model = (): FenwickModel => ({ values, bit: [...bit] });
    const snap = (note: string, line: number, vars: Vars) =>
      rec.add({
        state: this.view(model(), {
          marks: new Map(marks),
          arr: new Map([[i, 'new']]),
          ptr: [{ index: i - 1, label: 'i' }],
        }),
        note,
        line,
        vars,
      });
    snap(
      `a[${i}] changes from ${m.values[i]} to ${value}, so delta = ${value} − ${m.values[i]} = ${delta}.`,
      0,
      { i, delta },
    );
    for (let j = i; j <= n; j += lowbit(j)) {
      bit[j] += delta;
      marks.set(j, 'new');
      const next = j + lowbit(j);
      snap(
        `bit[${j}] covers ${j - lowbit(j) + 1}..${j} (includes ${i}) → add ${delta} → ${bit[j]}. Next: ${j} + ${lowbit(j)} = ${next}${next > n ? ' > n, done' : ''}.`,
        2,
        { j, 'j (binary)': bin(j, n), 'lowbit(j)': lowbit(j), delta, 'bit[j]': bit[j] },
      );
      marks.set(j, 'visited');
    }
    return bookend(
      { frames: rec.frames(), model: model(), code: FENWICK_CODE.update, ok: true },
      `Goal: set a[${i}] = ${value}. Only the cells whose ranges contain index ${i} change – found by repeatedly adding the lowest set bit.`,
      `Updated ${marks.size} cell${marks.size === 1 ? '' : 's'} instead of rebuilding everything – O(log n).`,
    );
  }
}
