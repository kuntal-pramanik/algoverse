import { Injectable } from '@angular/core';
import { FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellRow, LcaMethod, OpResult, TreeModel, TreeState, BNode } from '../models/tree';
import { bookend, plainInsert, treeView } from './binary-tree';

export const LCA_CODE: Record<LcaMethod, readonly string[]> = {
  recursive: [
    'lca(node, a, b):',
    '  if node = null: return null',
    '  if node = a or node = b: return node',
    '  L ← lca(node.left, a, b); R ← lca(node.right, a, b)',
    '  if L and R: return node        ▸ a and b split here',
    '  return L or R                   ▸ pass up whatever was found',
  ],
  lifting: [
    'up[0][v] ← parent(v)  (root → itself)',
    'up[k][v] ← up[k−1][ up[k−1][v] ]   ▸ 2^k-th ancestor',
    'if depth[a] < depth[b]: swap(a, b)',
    'lift a by diff = depth[a] − depth[b] using its set bits',
    'if a = b: return a',
    'for k ← LOG−1 down to 0: if up[k][a] ≠ up[k][b]: a, b ← up[k][a], up[k][b]',
    'return up[0][a]',
  ],
};

export const LCA_SEED = [40, 20, 60, 10, 30, 50, 70, 5, 15, 25, 35, 55, 65, 80, 33];
export const LCA_MAX = 20;

type Result = OpResult<TreeModel>;
type Vars = Record<string, VarValue>;

/** Every node by id plus parent and depth maps. */
function index(root: BNode | null) {
  const byId = new Map<number, BNode>();
  const parent = new Map<number, number>();
  const depth = new Map<number, number>();
  const walk = (n: BNode | null, p: BNode | null, d: number) => {
    if (!n) return;
    byId.set(n.id, n);
    parent.set(n.id, p ? p.id : n.id);
    depth.set(n.id, d);
    walk(n.left, n, d + 1);
    walk(n.right, n, d + 1);
  };
  walk(root, null, 0);
  return { byId, parent, depth };
}

export function findKey(root: BNode | null, key: number): BNode | null {
  if (!root) return null;
  if (root.key === key) return root;
  return findKey(root.left, key) ?? findKey(root.right, key);
}

/** Brute-force reference: deepest common element of the two ancestor chains. */
export function bruteLca(root: BNode | null, a: number, b: number): number | null {
  const { parent } = index(root);
  const na = findKey(root, a);
  const nb = findKey(root, b);
  if (!na || !nb) return null;
  const chain = (id: number) => {
    const out = [id];
    while (parent.get(id) !== id) {
      id = parent.get(id)!;
      out.push(id);
    }
    return out;
  };
  const anc = new Set(chain(na.id));
  const hit = chain(nb.id).find((id) => anc.has(id))!;
  return index(root).byId.get(hit)!.key;
}

/** Lowest common ancestor: plain recursion and binary lifting. */
@Injectable({ providedIn: 'root' })
export class LcaEngine {
  build(keys: readonly number[] = LCA_SEED): TreeModel {
    const t = { root: null as BNode | null, nextId: 0 };
    for (const k of keys) plainInsert(t, k);
    return { root: t.root, nextId: t.nextId };
  }

  view(
    m: TreeModel,
    marks = new Map<number, VisualState>(),
    sub?: Map<number, string>,
    rows?: CellRow[],
  ): TreeState {
    return treeView(m.root, { marks, sub: (n) => sub?.get(n.id), rows });
  }

  lca(m: TreeModel, a: number, b: number, method: LcaMethod): Result {
    return method === 'recursive' ? this.recursive(m, a, b) : this.lifting(m, a, b);
  }

  private recursive(m: TreeModel, a: number, b: number): Result {
    const rec = new FrameRecorder<TreeState>();
    const marks = new Map<number, VisualState>();
    const sub = new Map<number, string>();
    const na = findKey(m.root, a)!;
    const nb = findKey(m.root, b)!;
    const targets = (): [number, VisualState][] => [
      [na.id, 'pivot'],
      [nb.id, 'pivot'],
    ];
    const snap = (note: string, line: number, vars: Vars, hot?: [number, VisualState]) => {
      const mk = new Map<number, VisualState>([...marks, ...targets()]);
      if (hot) mk.set(hot[0], hot[1]);
      rec.add({ state: this.view(m, mk, new Map(sub)), note, line, vars });
    };
    let calls = 0;
    let answer: BNode | null = null;
    const go = (n: BNode | null): BNode | null => {
      if (!n) return null;
      calls++;
      if (n.key === a || n.key === b) {
        sub.set(n.id, `↑ ${n.key}`);
        marks.set(n.id, 'found');
        snap(
          `Node ${n.key} is one of the targets → return it to the parent (anything below it cannot be higher).`,
          2,
          { node: n.key, returns: n.key },
          [n.id, 'found'],
        );
        return n;
      }
      marks.set(n.id, 'active');
      snap(`Visit ${n.key}: not a target, so ask both subtrees.`, 3, { node: n.key });
      const L = go(n.left);
      const R = go(n.right);
      if (L && R) {
        answer = n;
        marks.set(n.id, 'path');
        sub.set(n.id, `LCA`);
        snap(
          `Left returned ${L.key} and right returned ${R.key}: the two targets are on different sides, so ${n.key} is the lowest common ancestor.`,
          4,
          { node: n.key, L: L.key, R: R.key, LCA: n.key },
          [n.id, 'path'],
        );
        return n;
      }
      const up = L ?? R;
      marks.set(n.id, 'visited');
      sub.set(n.id, up ? `↑ ${up.key}` : '↑ ∅');
      snap(
        up
          ? `Only one side found something (${up.key}) → pass ${up.key} up unchanged.`
          : `Neither subtree of ${n.key} contains a target → return null.`,
        5,
        { node: n.key, L: L ? L.key : null, R: R ? R.key : null, returns: up ? up.key : null },
      );
      return up;
    };
    const top = go(m.root);
    const result = answer ?? top;
    if (result) marks.set((result as BNode).id, 'path');
    const key = result ? (result as BNode).key : null;
    return bookend(
      {
        frames: rec.frames(),
        model: m,
        code: LCA_CODE.recursive,
        ok: key === bruteLca(m.root, a, b),
      },
      `Goal: lowest common ancestor of ${a} and ${b} – the deepest node that has both below it (a node counts as its own ancestor). Each call returns a target it found below, or null.`,
      `LCA(${a}, ${b}) = ${key}. The recursion visited ${calls} node${calls === 1 ? '' : 's'} – O(n) per query.`,
    );
  }

  private lifting(m: TreeModel, a: number, b: number): Result {
    const { byId, parent, depth } = index(m.root);
    const ids = [...byId.keys()].sort((x, y) => byId.get(x)!.key - byId.get(y)!.key);
    const n = ids.length;
    const LOG = Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
    const up: Map<number, number>[] = [];
    const rec = new FrameRecorder<TreeState>();
    const key = (id: number) => byId.get(id)!.key;
    const rows = (hot?: { k: number; id: number }): CellRow[] =>
      up.map((row, k) => ({
        label: `up[${k}] – ${2 ** k}${k === 0 ? 'st' : 'th'} ancestor`,
        cells: ids.map((id) => ({
          id: `u${k}-${id}`,
          value: row.has(id) ? key(row.get(id)!) : '·',
          caption: String(key(id)),
          state: hot && hot.k === k && hot.id === id ? ('active' as VisualState) : undefined,
        })),
      }));
    const depthSub = () => new Map(ids.map((id) => [id, `d=${depth.get(id)}`]));
    const snap = (
      note: string,
      line: number,
      marks: Map<number, VisualState>,
      vars: Vars,
      hot?: { k: number; id: number },
    ) => rec.add({ state: this.view(m, marks, depthSub(), rows(hot)), note, line, vars });

    // build table
    up.push(new Map(ids.map((id) => [id, parent.get(id)!])));
    snap(
      'up[0][v] is just the parent of v (the root points to itself). Depth is shown under each node.',
      0,
      new Map(),
      { LOG },
    );
    for (let k = 1; k < LOG; k++) {
      const row = new Map<number, number>();
      for (const id of ids) row.set(id, up[k - 1].get(up[k - 1].get(id)!)!);
      up.push(row);
      const sample = ids[ids.length - 1];
      snap(
        `up[${k}][v] = up[${k - 1}][up[${k - 1}][v]]: jumping 2^${k} = ${2 ** k} levels is two jumps of ${2 ** (k - 1)}. E.g. v = ${key(sample)}: up[${k - 1}] → ${key(up[k - 1].get(sample)!)} → ${key(row.get(sample)!)}.`,
        1,
        new Map([[sample, 'active']]),
        { k, jump: 2 ** k },
        { k, id: sample },
      );
    }

    let x = findKey(m.root, a)!.id;
    let y = findKey(m.root, b)!.id;
    const marks = () =>
      new Map<number, VisualState>([
        [x, 'compare'],
        [y, 'compare'],
      ]);
    if (depth.get(x)! < depth.get(y)!) [x, y] = [y, x];
    snap(
      `Query: make a the deeper node: a = ${key(x)} (depth ${depth.get(x)}), b = ${key(y)} (depth ${depth.get(y)}).`,
      2,
      marks(),
      { a: key(x), b: key(y) },
    );
    const diff = depth.get(x)! - depth.get(y)!;
    for (let k = 0; k < LOG; k++) {
      if ((diff >> k) & 1) {
        const from = x;
        x = up[k].get(x)!;
        snap(
          `diff = ${diff} = ${diff.toString(2)}₂ has bit ${k} set → jump a up 2^${k} = ${2 ** k} level${k ? 's' : ''}: ${key(from)} → ${key(x)}.`,
          3,
          marks(),
          { diff, k, a: key(x) },
          { k, id: from },
        );
      }
    }
    let ans: number;
    if (x === y) {
      ans = key(x);
      snap(
        `After lifting, a = b = ${ans}: b was an ancestor of a, so it is the LCA.`,
        4,
        new Map([[x, 'path']]),
        { LCA: ans },
      );
    } else {
      snap(
        `Now a = ${key(x)} and b = ${key(y)} are at the same depth ${depth.get(x)}.`,
        5,
        marks(),
        { a: key(x), b: key(y) },
      );
      for (let k = LOG - 1; k >= 0; k--) {
        const ux = up[k].get(x)!;
        const uy = up[k].get(y)!;
        if (ux !== uy) {
          snap(
            `up[${k}]: ${key(ux)} ≠ ${key(uy)} → still below the LCA, so both jump ${2 ** k} level${k ? 's' : ''}.`,
            5,
            marks(),
            { k, 'up[k][a]': key(ux), 'up[k][b]': key(uy) },
            { k, id: x },
          );
          x = ux;
          y = uy;
        } else {
          snap(
            `up[${k}]: both reach ${key(ux)} – that might overshoot the LCA, so don't jump.`,
            5,
            marks(),
            { k, 'up[k][a]': key(ux), 'up[k][b]': key(uy) },
            { k, id: x },
          );
        }
      }
      ans = key(up[0].get(x)!);
      snap(
        `a = ${key(x)} and b = ${key(y)} are now children of the LCA → answer up[0][a] = ${ans}.`,
        6,
        new Map([
          [up[0].get(x)!, 'path'],
          [x, 'visited'],
          [y, 'visited'],
        ]),
        { LCA: ans },
      );
    }
    return bookend(
      {
        frames: rec.frames(),
        model: m,
        code: LCA_CODE.lifting,
        ok: ans === bruteLca(m.root, a, b),
      },
      `Goal: LCA(${a}, ${b}) with binary lifting. Precompute every node's 1st, 2nd, 4th, 8th… ancestor once (O(n log n)); then each query climbs in power-of-two jumps.`,
      `LCA(${a}, ${b}) = ${ans}. Table: ${LOG} row${LOG > 1 ? 's' : ''} × ${n} nodes; each query takes O(log n) jumps.`,
    );
  }
}
