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
  delete: [
    'delete(key):',
    '  node ← find(key)',
    '  if node is not a leaf: swap key with its predecessor (largest key on its left)',
    '  remove key from the leaf',
    '  while node ≠ root has fewer than ⌈m / 2⌉ − 1 keys (underflow):',
    '    if a sibling has a spare key: rotate it through the parent – done',
    '    else merge node + parent key + sibling; node ← parent',
    '  if the root has no keys left: its only child becomes the root',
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

  /** Fewest keys a node other than the root may hold. */
  minKeys(order: number): number {
    return Math.ceil(order / 2) - 1;
  }

  delete(model: BTreeModel, key: number): BTreeResult {
    const { order, nextId } = model;
    const min = this.minKeys(order);
    let top = clone(model.root);
    const rec = new FrameRecorder<BTreeState>();
    const snap = (
      note: string,
      line: number,
      marks: [number, VisualState][],
      vars: Vars,
      hot?: { id: number; index: number },
      edge?: number,
    ) =>
      rec.add({
        state: this.view(
          { root: top, order, nextId },
          new Map(marks),
          hot,
          new Set(edge === undefined ? [] : [edge]),
        ),
        note,
        line,
        vars,
      });
    const list = (n: BTNode) => `[${n.keys.join(', ') || 'empty'}]`;
    const many = (n: number) => `${n} key${n === 1 ? '' : 's'}`;
    snap(
      `Goal: delete ${key}. Every node except the root must keep at least ⌈${order}/2⌉ − 1 = ${many(min)}, and all leaves must stay on one level. If a node gets too small, it borrows a key or merges with a sibling.`,
      0,
      [],
      { key, m: order, 'min keys': min },
    );

    // find the key
    const path: { node: BTNode; child: number }[] = [];
    let node = top;
    let at: number;
    for (;;) {
      const i = node.keys.filter((k) => k < key).length;
      at = i;
      if (node.keys[i] === key) break;
      if (!node.children.length) {
        snap(
          `${key} is not in the leaf ${list(node)} – it is not in the tree, so nothing changes.`,
          1,
          [[node.id, 'removed']],
          { key },
        );
        return { frames: rec.frames(), model, code: BTREE_CODE.delete, ok: false };
      }
      snap(
        `${key} is not in ${list(node)}; it falls into gap ${i} → go to child ${i}.`,
        1,
        [[node.id, 'active']],
        { key, child: i },
        undefined,
        node.children[i].id,
      );
      path.push({ node, child: i });
      node = node.children[i];
    }
    snap(
      `Found ${key} in ${list(node)}${node.children.length ? ' – not a leaf, so it separates two children and cannot just disappear' : ', which is a leaf'}.`,
      1,
      [[node.id, 'found']],
      { key, position: at },
      { id: node.id, index: at },
    );

    if (node.children.length) {
      const inner = node;
      const slot = at;
      path.push({ node, child: at });
      node = node.children[at];
      while (node.children.length) {
        path.push({ node, child: node.children.length - 1 });
        node = node.children[node.children.length - 1];
      }
      at = node.keys.length - 1;
      const pred = node.keys[at];
      inner.keys[slot] = pred;
      node.keys[at] = key;
      snap(
        `Swap ${key} with its predecessor ${pred}, the largest key to its left. ${pred} keeps the order intact, and ${key} now sits in a leaf.`,
        2,
        [
          [inner.id, 'new'],
          [node.id, 'active'],
        ],
        { key, predecessor: pred },
        { id: node.id, index: at },
      );
    }

    node.keys.splice(at, 1);
    const enough = !path.length || node.keys.length >= min;
    snap(
      `Remove ${key} from the leaf → ${list(node)}. ${
        !path.length
          ? 'The root may hold any number of keys, so we are done.'
          : enough
            ? `It still has ${many(node.keys.length)} (minimum ${min}), so we are done.`
            : `It has ${many(node.keys.length)} but needs at least ${min} – underflow.`
      }`,
      3,
      [[node.id, enough ? 'found' : 'swap']],
      { key, keys: node.keys.length, 'min keys': min },
    );

    let borrows = 0;
    let merges = 0;
    while (path.length && node.keys.length < min) {
      const { node: parent, child } = path.pop()!;
      const left = parent.children[child - 1] as BTNode | undefined;
      const right = parent.children[child + 1] as BTNode | undefined;
      const donor = left && left.keys.length > min ? left : right;
      if (donor && donor.keys.length > min) {
        const fromLeft = donor === left;
        const sep = fromLeft ? child - 1 : child;
        const down = parent.keys[sep];
        const up = fromLeft ? donor.keys.pop()! : donor.keys.shift()!;
        parent.keys[sep] = up;
        if (fromLeft) {
          node.keys.unshift(down);
          if (donor.children.length) node.children.unshift(donor.children.pop()!);
        } else {
          node.keys.push(down);
          if (donor.children.length) node.children.push(donor.children.shift()!);
        }
        borrows++;
        snap(
          `Borrow: the ${fromLeft ? 'left' : 'right'} sibling has a key to spare. ${up} moves up into the parent and ${down} moves down → ${list(node)}. Going through the parent keeps everything sorted.`,
          5,
          [
            [donor.id, 'visited'],
            [parent.id, 'active'],
            [node.id, 'new'],
          ],
          { down, up },
          { id: parent.id, index: sep },
        );
        break;
      }
      // merge the right one of the pair into the left one
      const sep = left ? child - 1 : child;
      const keep = left ?? node;
      const gone = left ? node : right!;
      const down = parent.keys[sep];
      keep.keys.push(down, ...gone.keys);
      keep.children.push(...gone.children);
      parent.keys.splice(sep, 1);
      parent.children.splice(sep + 1, 1);
      merges++;
      const short = path.length > 0 && parent.keys.length < min;
      snap(
        `Merge: no sibling can spare a key, so the node, the parent key ${down} and the ${left ? 'left' : 'right'} sibling become one node ${list(keep)}. The parent is left with ${many(parent.keys.length)}${short ? ` – fewer than ${min}, so it underflows next` : ''}.`,
        6,
        [
          [keep.id, 'new'],
          [parent.id, short ? 'swap' : 'active'],
        ],
        { down, 'parent keys': parent.keys.length },
      );
      node = parent;
    }
    if (!top.keys.length && top.children.length) {
      top = top.children[0];
      snap(
        `The root has no keys left, so its only child ${list(top)} becomes the root – the tree gets one level shorter.`,
        7,
        [[top.id, 'new']],
        { height: '−1' },
      );
    }
    const result: BTreeModel = { root: top, order, nextId };
    const times = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
    rec.add({
      state: this.view(result),
      note: `Deleted ${key}${borrows || merges ? ` with ${[borrows && times(borrows, 'borrow'), merges && times(merges, 'merge')].filter(Boolean).join(' and ')}` : ' without any repair'}. Every node is within limits and all leaves are on the same level. Cost: O(log n).`,
      line: -1,
      vars: { key, borrows, merges },
    });
    return { frames: rec.frames(), model: result, code: BTREE_CODE.delete, ok: true };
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
