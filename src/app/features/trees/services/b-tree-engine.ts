import { Injectable } from '@angular/core';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { BTNode, BTreeModel, BTreeNodeView, BTreeState } from '../models/tree';

export const BTREE_CODE = {
  insert: [
    'insert(key):',
    '  node ← root; descend: child i = number of keys < key',
    '  insert key into the leaf in sorted order',
    '  while node has m keys (overflow):',
    '    median ← keys[⌊m / 2⌋]',
    '    split: left keys | median | right keys',
    '    push median up into the parent (new root if none)',
  ],
  search: [
    'search(node, key):',
    '  i ← first index with key ≤ keys[i]',
    '  if keys[i] = key: found',
    '  if node is a leaf: not found',
    '  return search(children[i], key)',
  ],
};

export const BTREE_SEED = [10, 20, 5, 6, 12, 30, 7, 17, 3, 25];
export const BTREE_MAX_KEYS = 24;
/** Width of one key slot in the node drawing. */
export const KEY_W = 30;
const PAD = 8;
const NODE_H = 30;

export interface BTreeResult {
  readonly frames: Frame<BTreeState>[];
  readonly model: BTreeModel;
  readonly code: readonly string[];
  readonly ok: boolean;
}

type Vars = Record<string, VarValue>;
type Marks = ReadonlyMap<number, VisualState>;

function clone(n: BTNode): BTNode {
  return { id: n.id, keys: [...n.keys], children: n.children.map(clone) };
}

/** In-order key list (used by specs to check ordering). */
export function btreeKeys(n: BTNode, out: number[] = []): number[] {
  if (!n.children.length) {
    out.push(...n.keys);
    return out;
  }
  n.keys.forEach((k, i) => {
    btreeKeys(n.children[i], out);
    out.push(k);
  });
  btreeKeys(n.children[n.keys.length], out);
  return out;
}

/** All nodes, for invariant checks. */
export function btreeNodes(n: BTNode, depth = 0, out: { node: BTNode; depth: number }[] = []) {
  out.push({ node: n, depth });
  n.children.forEach((c) => btreeNodes(c, depth + 1, out));
  return out;
}

const nodeWidth = (keys: number) => Math.max(1, keys) * KEY_W + PAD;

/** B-tree of order m (max m children, max m − 1 keys per node). */
@Injectable({ providedIn: 'root' })
export class BTreeEngine {
  empty(order: number): BTreeModel {
    return { root: { id: 0, keys: [], children: [] }, order, nextId: 1 };
  }

  seed(order = 3, keys: readonly number[] = BTREE_SEED): BTreeModel {
    let m = this.empty(order);
    for (const k of keys) m = this.insert(m, k, true).model;
    return m;
  }

  view(
    m: BTreeModel,
    marks: Marks = new Map(),
    hot?: { id: number; index: number },
    activeEdges: ReadonlySet<number> = new Set(),
  ): BTreeState {
    const maxW = nodeWidth(m.order - 1);
    const pos = layoutTree(
      m.root,
      (n) => n.children,
      (n) => n.id,
      { xGap: maxW + 18, yGap: 86, pad: maxW / 2 + 12 },
    );
    const nodes: BTreeNodeView[] = [];
    const edges: BTreeState['edges'][number][] = [];
    let width = 0;
    let height = 0;
    const walk = (n: BTNode) => {
      const p = pos.get(n.id)!;
      nodes.push({
        id: n.id,
        x: p.x,
        y: p.y,
        keys: [...n.keys],
        state: marks.get(n.id),
        hotKey: hot?.id === n.id ? hot.index : undefined,
      });
      width = Math.max(width, p.x + nodeWidth(n.keys.length) / 2 + 12);
      height = Math.max(height, p.y + NODE_H / 2 + 16);
      const left = p.x - nodeWidth(n.keys.length) / 2 + PAD / 2;
      n.children.forEach((c, i) => {
        const cp = pos.get(c.id)!;
        edges.push({
          id: `${n.id}-${c.id}`,
          x1: left + i * KEY_W,
          y1: p.y + NODE_H / 2,
          x2: cp.x,
          y2: cp.y - NODE_H / 2,
          active: activeEdges.has(c.id),
        });
        walk(c);
      });
    };
    walk(m.root);
    nodes.sort((a, b) => a.id - b.id);
    return { nodes, edges, width: Math.max(width, 240), height: Math.max(height, 120) };
  }

  /** Inserts a key; `quiet` skips frame generation (seeding). */
  insert(model: BTreeModel, key: number, quiet = false): BTreeResult {
    const root = clone(model.root);
    let nextId = model.nextId;
    let top = root;
    const order = model.order;
    const rec = new FrameRecorder<BTreeState>();
    const current = (): BTreeModel => ({ root: top, order, nextId });
    const snap = (
      note: string,
      line: number,
      marks: Marks,
      vars: Vars,
      hot?: { id: number; index: number },
      edges?: Set<number>,
    ) => {
      if (!quiet) rec.add({ state: this.view(current(), marks, hot, edges), note, line, vars });
    };
    snap(
      `Goal: insert ${key}. Every node keeps its keys sorted and holds at most m − 1 = ${order - 1} keys; all leaves stay on the same level, so the tree grows upward by splitting.`,
      0,
      new Map(),
      { key, m: order, 'max keys': order - 1 },
    );

    // descend
    const path: { node: BTNode; child: number }[] = [];
    const visited = new Set<number>();
    let node = root;
    for (;;) {
      const i = node.keys.filter((k) => k < key).length;
      if (node.keys[i] === key) {
        snap(
          `${key} is already in this node – a B-tree stores each key once, so nothing changes.`,
          1,
          new Map([[node.id, 'removed']]),
          { key },
          { id: node.id, index: i },
        );
        return { frames: rec.frames(), model: model, code: BTREE_CODE.insert, ok: false };
      }
      visited.add(node.id);
      if (!node.children.length) {
        snap(
          `Leaf [${node.keys.join(', ') || 'empty'}] reached: ${key} goes at position ${i} (${i} key${i === 1 ? '' : 's'} are smaller).`,
          1,
          new Map([[node.id, 'active']]),
          { key, position: i },
        );
        break;
      }
      const why =
        i === 0
          ? `${key} < ${node.keys[0]}`
          : i === node.keys.length
            ? `${key} > ${node.keys[i - 1]}`
            : `${node.keys[i - 1]} < ${key} < ${node.keys[i]}`;
      snap(
        `In [${node.keys.join(', ')}]: ${why} → follow child ${i}.`,
        1,
        new Map([[node.id, 'active']]),
        { key, child: i },
        undefined,
        new Set([node.children[i].id]),
      );
      path.push({ node, child: i });
      node = node.children[i];
    }

    const pos = node.keys.filter((k) => k < key).length;
    node.keys.splice(pos, 0, key);
    snap(
      `Insert ${key} into the leaf → [${node.keys.join(', ')}].`,
      2,
      new Map([[node.id, 'new']]),
      { key, keys: node.keys.length },
      { id: node.id, index: pos },
    );

    // split while overflowing
    let splits = 0;
    while (node.keys.length > order - 1) {
      const mid = Math.floor(node.keys.length / 2);
      const median = node.keys[mid];
      snap(
        `Overflow: the node has ${node.keys.length} keys but may hold only ${order - 1}. Split around the median ${median} (index ⌊${node.keys.length}/2⌋ = ${mid}).`,
        4,
        new Map([[node.id, 'swap']]),
        { keys: node.keys.length, max: order - 1, median },
        { id: node.id, index: mid },
      );
      const right: BTNode = {
        id: nextId++,
        keys: node.keys.slice(mid + 1),
        children: node.children.slice(mid + 1),
      };
      node.keys = node.keys.slice(0, mid);
      node.children = node.children.slice(0, mid + 1);
      const parentEntry = path.pop();
      splits++;
      if (!parentEntry) {
        const newRoot: BTNode = { id: nextId++, keys: [median], children: [node, right] };
        top = newRoot;
        snap(
          `${node.id === root.id ? 'The root' : 'This node'} had no parent, so ${median} becomes a new root – the tree grows one level taller.`,
          6,
          new Map<number, VisualState>([
            [newRoot.id, 'new'],
            [node.id, 'visited'],
            [right.id, 'visited'],
          ]),
          { median, height: '+1' },
          { id: newRoot.id, index: 0 },
        );
        break;
      }
      const parent = parentEntry.node;
      parent.keys.splice(parentEntry.child, 0, median);
      parent.children.splice(parentEntry.child + 1, 0, right);
      snap(
        `Left half [${node.keys.join(', ')}] and right half [${right.keys.join(', ')}] become siblings; ${median} moves up into the parent → [${parent.keys.join(', ')}].`,
        6,
        new Map<number, VisualState>([
          [parent.id, 'new'],
          [node.id, 'visited'],
          [right.id, 'visited'],
        ]),
        { median, 'parent keys': parent.keys.length },
        { id: parent.id, index: parentEntry.child },
      );
      node = parent;
    }
    const result: BTreeModel = { root: top, order, nextId };
    if (!quiet) {
      rec.add({
        state: this.view(result),
        note: `Inserted ${key}${splits ? ` with ${splits} split${splits > 1 ? 's' : ''}` : ' without any split'}. Every node is within limits and all leaves are on the same level.`,
        line: -1,
        vars: { key, splits },
      });
    }
    return { frames: rec.frames(), model: result, code: BTREE_CODE.insert, ok: true };
  }

  search(model: BTreeModel, key: number): BTreeResult {
    const rec = new FrameRecorder<BTreeState>();
    const visited = new Map<number, VisualState>();
    const snap = (
      note: string,
      line: number,
      marks: Marks,
      vars: Vars,
      hot?: { id: number; index: number },
      edges?: Set<number>,
    ) => rec.add({ state: this.view(model, marks, hot, edges), note, line, vars });
    snap(
      `Goal: find ${key}. Inside each node, scan the sorted keys; if not there, the gap it falls into tells us which child to visit.`,
      0,
      new Map(),
      { key },
    );
    let node = model.root;
    let depth = 0;
    for (;;) {
      depth++;
      const i = node.keys.findIndex((k) => key <= k);
      const idx = i === -1 ? node.keys.length : i;
      if (node.keys[idx] === key) {
        visited.set(node.id, 'found');
        snap(
          `Found ${key} at position ${idx} of [${node.keys.join(', ')}] after visiting ${depth} node${depth > 1 ? 's' : ''}.`,
          2,
          new Map(visited),
          { key, depth },
          { id: node.id, index: idx },
        );
        return { frames: rec.frames(), model, code: BTREE_CODE.search, ok: true };
      }
      if (!node.children.length) {
        visited.set(node.id, 'removed');
        snap(
          `${key} is not in the leaf [${node.keys.join(', ') || 'empty'}] – so it is not in the tree. Visited ${depth} node${depth > 1 ? 's' : ''}.`,
          3,
          new Map(visited),
          { key, depth },
        );
        return { frames: rec.frames(), model, code: BTREE_CODE.search, ok: false };
      }
      visited.set(node.id, 'active');
      snap(
        `${key} is not in [${node.keys.join(', ')}]; it falls into gap ${idx} → go to child ${idx}.`,
        4,
        new Map(visited),
        { key, gap: idx },
        undefined,
        new Set([node.children[idx].id]),
      );
      visited.set(node.id, 'visited');
      node = node.children[idx];
    }
  }
}
