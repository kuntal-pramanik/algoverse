import { Injectable } from '@angular/core';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { OpResult, TreeState, UnionFindModel } from '../models/tree';
import { bookend } from './binary-tree';

export const UF_CODE = {
  find: [
    'find(x):',
    '  if parent[x] ≠ x:',
    '    parent[x] ← find(parent[x])   ▸ path compression',
    '  return parent[x]',
  ],
  union: [
    'union(a, b):',
    '  ra ← find(a); rb ← find(b)',
    '  if ra = rb: already in the same set',
    '  if rank[ra] < rank[rb]: parent[ra] ← rb',
    '  else if rank[ra] > rank[rb]: parent[rb] ← ra',
    '  else: parent[rb] ← ra; rank[ra] ← rank[ra] + 1',
  ],
};

export const UF_SIZE = 10;
export const UF_SEED: readonly [number, number][] = [
  [0, 1],
  [2, 3],
  [1, 3],
  [5, 6],
  [7, 8],
  [8, 9],
];

type Result = OpResult<UnionFindModel>;
type Marks = Map<number, VisualState>;

interface Work {
  parent: number[];
  rank: number[];
}

/** Disjoint-set forest with union by rank and path compression. */
@Injectable({ providedIn: 'root' })
export class UnionFindEngine {
  seed(n = UF_SIZE, unions: readonly (readonly [number, number])[] = UF_SEED): UnionFindModel {
    let m: UnionFindModel = {
      parent: Array.from({ length: n }, (_, i) => i),
      rank: new Array<number>(n).fill(0),
    };
    for (const [a, b] of unions) m = this.unionRaw(m, a, b).model;
    return m;
  }

  /** Roots of every element (handy for tests / UI). */
  rootOf(m: UnionFindModel, x: number): number {
    let r = x;
    while (m.parent[r] !== r) r = m.parent[r];
    return r;
  }

  view(m: UnionFindModel, marks: Marks = new Map()): TreeState {
    const n = m.parent.length;
    const kids = new Map<number, number[]>();
    const roots: number[] = [];
    for (let i = 0; i < n; i++) {
      if (m.parent[i] === i) roots.push(i);
      else kids.set(m.parent[i], [...(kids.get(m.parent[i]) ?? []), i]);
    }
    const nodes: GraphNodeDatum[] = [];
    const edges: GraphEdgeDatum[] = [];
    let offset = 0;
    for (const r of roots) {
      // wrap ids in objects: layoutTree treats a falsy root (element 0) as empty
      const pos = layoutTree<{ v: number }>(
        { v: r },
        ({ v }) => (kids.get(v) ?? []).map((k) => ({ v: k })),
        ({ v }) => v,
        { xGap: 56, yGap: 78, pad: 0 },
      );
      const xs = [...pos.values()].map((p) => p.x);
      const minX = Math.min(...xs);
      for (const [key, p] of pos) {
        const id = Number(key);
        nodes.push({
          id,
          x: 40 + offset + p.x - minX,
          y: 40 + p.y,
          label: String(id),
          state: marks.get(id) ?? (id === r ? 'pivot' : undefined),
          sub: id === r ? `rank ${m.rank[id]}` : undefined,
        });
      }
      offset += Math.max(...xs) - minX + 76;
    }
    for (let i = 0; i < n; i++) {
      if (m.parent[i] !== i) {
        const s = marks.get(i);
        edges.push({
          id: `p${i}`,
          from: i,
          to: m.parent[i],
          directed: true,
          state: s === 'active' || s === 'visited' || s === 'new' ? 'active' : undefined,
        });
      }
    }
    nodes.sort((a, b) => Number(a.id) - Number(b.id));
    return {
      nodes,
      edges,
      rows: [
        {
          label: 'parent[i]',
          cells: m.parent.map((p, i) => ({
            id: `p${i}`,
            value: p,
            caption: String(i),
            state: marks.get(i),
          })),
        },
        {
          label: 'rank[i]',
          cells: m.rank.map((r, i) => ({
            id: `r${i}`,
            value: r,
            caption: String(i),
            state: m.parent[i] === i ? 'pivot' : 'muted',
          })),
        },
      ],
    };
  }

  find(model: UnionFindModel, x: number): Result {
    const w: Work = { parent: [...model.parent], rank: [...model.rank] };
    const rec = new FrameRecorder<TreeState>();
    const root = this.findTraced(w, x, rec);
    const m = this.freeze(w);
    return bookend(
      { frames: rec.frames(), model: m, code: UF_CODE.find, ok: true },
      `Goal: which set does ${x} belong to? Each set is a tree and its root is the set's "representative". Follow parent pointers up to the root – then point every node on the way directly at the root (path compression) so the next find is almost instant.`,
      `find(${x}) = ${root}. Thanks to path compression and union by rank, each operation costs O(α(n)) – practically constant.`,
    );
  }

  union(model: UnionFindModel, a: number, b: number): Result {
    const r = this.unionRaw(model, a, b);
    return bookend(
      r,
      `Goal: merge the sets containing ${a} and ${b}. Find both roots; if they differ, hang the shorter tree (lower rank) under the taller one so trees stay shallow.`,
      r.ok
        ? `${a} and ${b} are now in the same set (root ${this.rootOf(r.model, a)}).`
        : `${a} and ${b} were already in the same set – nothing to merge.`,
    );
  }

  private unionRaw(model: UnionFindModel, a: number, b: number): Result {
    const w: Work = { parent: [...model.parent], rank: [...model.rank] };
    const rec = new FrameRecorder<TreeState>();
    const snap = (note: string, line: number, marks: Marks, vars: Record<string, VarValue>) =>
      rec.add({ state: this.view(this.freeze(w), marks), note, line, vars });
    snap(
      `union(${a}, ${b}): first find the root of each.`,
      1,
      new Map<number, VisualState>([
        [a, 'active'],
        [b, 'active'],
      ]),
      { a, b },
    );
    const ra = this.findTraced(w, a, rec, 1);
    const rb = this.findTraced(w, b, rec, 1);
    if (ra === rb) {
      snap(
        `Both roots are ${ra} → ${a} and ${b} are already connected.`,
        2,
        new Map([[ra, 'found']]),
        { ra, rb },
      );
      return { frames: rec.frames(), model: this.freeze(w), code: UF_CODE.union, ok: false };
    }
    const both = new Map<number, VisualState>([
      [ra, 'compare'],
      [rb, 'compare'],
    ]);
    snap(
      `Roots differ: ${ra} (rank ${w.rank[ra]}) vs ${rb} (rank ${w.rank[rb]}). Rank ≈ tree height.`,
      3,
      both,
      { ra, rb, 'rank[ra]': w.rank[ra], 'rank[rb]': w.rank[rb] },
    );
    let line: number;
    let note: string;
    let child: number;
    let parent: number;
    if (w.rank[ra] < w.rank[rb]) {
      [child, parent, line] = [ra, rb, 3];
      note = `rank[${ra}] < rank[${rb}] → attach ${ra} under ${rb}; height does not grow.`;
    } else if (w.rank[ra] > w.rank[rb]) {
      [child, parent, line] = [rb, ra, 4];
      note = `rank[${ra}] > rank[${rb}] → attach ${rb} under ${ra}; height does not grow.`;
    } else {
      [child, parent, line] = [rb, ra, 5];
      note = `Equal ranks → attach ${rb} under ${ra} and increase rank[${ra}] to ${w.rank[ra] + 1} (this tree got one level taller).`;
      w.rank[ra]++;
    }
    w.parent[child] = parent;
    snap(
      note,
      line,
      new Map<number, VisualState>([
        [child, 'new'],
        [parent, 'found'],
      ]),
      { ra, rb, [`parent[${child}]`]: parent, [`rank[${parent}]`]: w.rank[parent] },
    );
    return { frames: rec.frames(), model: this.freeze(w), code: UF_CODE.union, ok: true };
  }

  private findTraced(
    w: Work,
    x: number,
    rec: FrameRecorder<TreeState>,
    outerLine?: number,
  ): number {
    const snap = (note: string, line: number, marks: Marks, vars: Record<string, VarValue>) =>
      rec.add({ state: this.view(this.freeze(w), marks), note, line: outerLine ?? line, vars });
    const path = [x];
    let r = x;
    snap(`Start find(${x}).`, 0, new Map([[x, 'active']]), { x });
    while (w.parent[r] !== r) {
      r = w.parent[r];
      path.push(r);
      snap(
        `parent[${path[path.length - 2]}] = ${r} ≠ ${path[path.length - 2]} → keep climbing.`,
        1,
        new Map<number, VisualState>([
          ...path.map<[number, VisualState]>((p) => [p, 'visited']),
          [r, 'active'],
        ]),
        { x, cur: r },
      );
    }
    snap(
      `parent[${r}] = ${r}: ${r} is the root (representative).`,
      3,
      new Map<number, VisualState>([
        ...path.map<[number, VisualState]>((p) => [p, 'visited']),
        [r, 'found'],
      ]),
      { x, root: r },
    );
    for (const p of path.slice(0, -2)) {
      w.parent[p] = r;
      snap(
        `Path compression: point ${p} straight at the root ${r}.`,
        2,
        new Map<number, VisualState>([
          [p, 'new'],
          [r, 'found'],
        ]),
        { x, root: r, [`parent[${p}]`]: r },
      );
    }
    return r;
  }

  private freeze(w: Work): UnionFindModel {
    return { parent: [...w.parent], rank: [...w.rank] };
  }
}
