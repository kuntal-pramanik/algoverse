import { Injectable } from '@angular/core';
import { CallTracker } from '../../../shared/player/calls';
import { VisualState } from '../../../shared/visual/visual-state';
import { BNode, CellRow, OpResult, Traversal, TreeModel, TreeState } from '../models/tree';
import {
  Marks,
  Tracer,
  WorkTree,
  bookend,
  mk,
  newNode,
  pathMarks,
  plainInsert,
  replaceChild,
  treeView,
  work,
} from './binary-tree';

export const BST_CODE = {
  insert: [
    'insert(key):',
    '  if root = null: root ← Node(key); return',
    '  cur ← root',
    '  if key < cur.key: cur ← cur.left',
    '  else if key > cur.key: cur ← cur.right',
    '  else: duplicate → stop',
    '  attach Node(key) in the empty slot',
  ],
  search: [
    'search(key):',
    '  cur ← root',
    '  while cur ≠ null',
    '    if key = cur.key: return cur',
    '    if key < cur.key: cur ← cur.left',
    '    else: cur ← cur.right',
    '  return not found',
  ],
  delete: [
    'delete(key): find node with key',
    '  if node is a leaf: remove it',
    '  else if node has one child: link child to parent',
    '  else: succ ← leftmost node of node.right',
    '    node.key ← succ.key',
    '    remove succ (it has no left child)',
  ],
  min: [
    'min():',
    '  cur ← root',
    '  while cur.left ≠ null',
    '    cur ← cur.left',
    '  return cur.key',
  ],
  max: [
    'max():',
    '  cur ← root',
    '  while cur.right ≠ null',
    '    cur ← cur.right',
    '  return cur.key',
  ],
  inorder: [
    'inorder(node):  ▸ Left, Node, Right',
    '  if node = null: return',
    '  inorder(node.left)',
    '  visit(node)',
    '  inorder(node.right)',
  ],
  preorder: [
    'preorder(node):  ▸ Node, Left, Right',
    '  if node = null: return',
    '  visit(node)',
    '  preorder(node.left)',
    '  preorder(node.right)',
  ],
  postorder: [
    'postorder(node):  ▸ Left, Right, Node',
    '  if node = null: return',
    '  postorder(node.left)',
    '  postorder(node.right)',
    '  visit(node)',
  ],
  levelorder: [
    'levelOrder():',
    '  queue ← [root]',
    '  while queue not empty',
    '    node ← dequeue(); visit(node)',
    '    if node.left: enqueue(node.left)',
    '    if node.right: enqueue(node.right)',
  ],
} as const;

export const BST_SEED = [50, 30, 70, 20, 40, 60, 80, 35, 65, 85];
export const BST_MAX_NODES = 31;

type Result = OpResult<TreeModel>;

/** Animated binary-search-tree operations. */
@Injectable({ providedIn: 'root' })
export class BstEngine {
  seed(keys: readonly number[] = BST_SEED): TreeModel {
    const t: WorkTree = { root: null, nextId: 1 };
    keys.forEach((k) => plainInsert(t, k));
    return t;
  }

  view(model: TreeModel, marks?: Marks, rows?: readonly CellRow[]): TreeState {
    return treeView(model.root, { marks, rows });
  }

  insert(model: TreeModel, key: number): Result {
    const r = this.insertRaw(model, key);
    return bookend(
      r,
      `Goal: insert ${key}. Rule of a BST: everything left of a node is smaller, everything right is larger. We compare ${key} with nodes from the root down until we find an empty spot.`,
      r.ok
        ? `Inserted ${key} at depth ${depthOf(r.model.root, key)}. Cost: one comparison per level – O(h), where h is the tree height.`
        : `${key} was already present, so the tree is unchanged.`,
    );
  }

  private insertRaw(model: TreeModel, key: number): Result {
    const t = work(model);
    const tr = this.tracer(t);
    const code = BST_CODE.insert;
    if (!t.root) {
      t.root = newNode(t, key);
      tr.snap(`The tree is empty – ${key} becomes the root.`, 1, mk([t.root.id, 'new']), { key });
      return this.done(tr, t, code, true);
    }
    let cur: BNode = t.root;
    const path: number[] = [];
    tr.snap(`Insert ${key}: start at the root (${cur.key}).`, 2, mk([cur.id, 'active']), { key });
    for (;;) {
      if (key === cur.key) {
        tr.snap(
          `${key} already exists – keys in this BST are unique, nothing to insert.`,
          5,
          pathMarks(path, [cur.id, 'swap']),
          { key, cur: cur.key },
        );
        return this.done(tr, t, code, false);
      }
      const left = key < cur.key;
      tr.snap(
        `${key} ${left ? '<' : '>'} ${cur.key}. In a BST ${left ? 'smaller keys live in the LEFT subtree' : 'larger keys live in the RIGHT subtree'} → go ${left ? 'left' : 'right'}.`,
        left ? 3 : 4,
        pathMarks(path, [cur.id, 'compare']),
        { key, cur: cur.key, cmp: left ? '<' : '>' },
      );
      path.push(cur.id);
      const next = left ? cur.left : cur.right;
      if (!next) {
        const n = newNode(t, key);
        if (left) cur.left = n;
        else cur.right = n;
        tr.snap(
          `Empty ${left ? 'left' : 'right'} slot – attach ${key} as a child of ${cur.key}.`,
          6,
          pathMarks(path, [n.id, 'new']),
          { key, parent: cur.key, depth: path.length },
        );
        return this.done(tr, t, code, true);
      }
      cur = next;
    }
  }

  search(model: TreeModel, key: number): Result {
    const r = this.searchRaw(model, key);
    return bookend(
      r,
      `Goal: find ${key}. Because the tree is ordered, each comparison discards a whole subtree – just like binary search on a sorted array.`,
      r.ok
        ? `${key} found. We only touched one node per level: O(h) instead of checking all ${countNodes(r.model.root)} nodes.`
        : `${key} is absent – we proved it by reaching an empty link where it would have to be.`,
    );
  }

  private searchRaw(model: TreeModel, key: number): Result {
    const t = work(model);
    const tr = this.tracer(t);
    const code = BST_CODE.search;
    const path: number[] = [];
    let cur = t.root;
    let steps = 0;
    tr.snap(`Search for ${key} starting at the root.`, 1, mk([cur?.id, 'active']), { key });
    while (cur) {
      steps++;
      if (key === cur.key) {
        tr.snap(
          `Found ${key} after ${steps} comparison${steps > 1 ? 's' : ''}.`,
          3,
          pathMarks(path, [cur.id, 'found']),
          { key, cur: cur.key, steps },
        );
        return this.done(tr, t, code, true);
      }
      const left = key < cur.key;
      tr.snap(
        `${key} ${left ? '<' : '>'} ${cur.key}, so ${key} can only be in the ${left ? 'left' : 'right'} subtree – the other half is skipped.`,
        left ? 4 : 5,
        pathMarks(path, [cur.id, 'compare']),
        { key, cur: cur.key, steps },
      );
      path.push(cur.id);
      cur = left ? cur.left : cur.right;
    }
    tr.snap(`Reached an empty link – ${key} is not in the tree.`, 6, pathMarks(path), {
      key,
      steps,
    });
    return this.done(tr, t, code, false);
  }

  delete(model: TreeModel, key: number): Result {
    const r = this.deleteRaw(model, key);
    return bookend(
      r,
      `Goal: delete ${key} while keeping the BST order. Three cases: the node is a leaf, has one child, or has two children (then we borrow its in-order successor).`,
      r.ok
        ? `${key} deleted and the "left < node < right" rule still holds everywhere. Cost: O(h).`
        : `${key} was not found, so nothing changed.`,
    );
  }

  private deleteRaw(model: TreeModel, key: number): Result {
    const t = work(model);
    const tr = this.tracer(t);
    const code = BST_CODE.delete;
    const path: number[] = [];
    let parent: BNode | null = null;
    let cur = t.root;
    while (cur && cur.key !== key) {
      const left = key < cur.key;
      tr.snap(
        `Looking for ${key}: ${key} ${left ? '<' : '>'} ${cur.key} → go ${left ? 'left' : 'right'}.`,
        0,
        pathMarks(path, [cur.id, 'compare']),
        { key, cur: cur.key },
      );
      path.push(cur.id);
      parent = cur;
      cur = left ? cur.left : cur.right;
    }
    if (!cur) {
      tr.snap(`${key} is not in the tree – nothing to delete.`, 0, pathMarks(path), { key });
      return this.done(tr, t, code, false);
    }
    const node = cur;
    const kids = (node.left ? 1 : 0) + (node.right ? 1 : 0);
    tr.snap(
      `Found ${key}. It has ${kids} child${kids === 1 ? '' : 'ren'}.`,
      0,
      pathMarks(path, [node.id, 'swap']),
      { key, children: kids },
    );

    if (kids === 0) {
      tr.snap(`Case 1 – leaf: simply unlink ${key}.`, 1, mk([node.id, 'removed']), {
        key,
        case: 'leaf',
      });
      replaceChild(t, parent, node, null);
      tr.snap(`${key} removed.`, 1, mk([parent?.id, 'active']), { key, case: 'leaf' });
    } else if (kids === 1) {
      const child = (node.left ?? node.right)!;
      tr.snap(
        `Case 2 – one child: ${child.key} takes ${key}'s place.`,
        2,
        mk([node.id, 'removed'], [child.id, 'active']),
        { key, child: child.key, case: 'one child' },
      );
      replaceChild(t, parent, node, child);
      tr.snap(
        `${key} removed; subtree rooted at ${child.key} moved up.`,
        2,
        mk([child.id, 'found']),
        { key, case: 'one child' },
      );
    } else {
      let sp: BNode = node;
      let s = node.right!;
      const sPath = [node.id];
      tr.snap(
        `Case 3 – two children: find the in-order successor (min of the right subtree).`,
        3,
        mk([node.id, 'swap'], [s.id, 'compare']),
        { key, case: 'two children', succ: s.key },
      );
      while (s.left) {
        sPath.push(s.id);
        sp = s;
        s = s.left;
        tr.snap(`Go left to ${s.key}.`, 3, pathMarks(sPath, [node.id, 'swap'], [s.id, 'compare']), {
          key,
          succ: s.key,
        });
      }
      tr.snap(
        `Successor is ${s.key}. Copy it into the node holding ${key}.`,
        4,
        mk([node.id, 'swap'], [s.id, 'pivot']),
        { key, succ: s.key },
      );
      node.key = s.key;
      tr.snap(
        `Node now holds ${s.key}; remove the old successor node.`,
        5,
        mk([node.id, 'new'], [s.id, 'removed']),
        { key, succ: s.key },
      );
      replaceChild(t, sp, s, s.right);
      tr.snap(`Deleted ${key}; BST order is preserved.`, 5, mk([node.id, 'found']), {
        key,
        succ: node.key,
      });
    }
    return this.done(tr, t, code, true);
  }

  extreme(model: TreeModel, which: 'min' | 'max'): Result {
    const r = this.extremeRaw(model, which);
    const dir = which === 'min' ? 'left' : 'right';
    return bookend(
      r,
      `Goal: find the ${which}imum. ${which === 'min' ? 'Smaller' : 'Larger'} keys are always to the ${dir}, so we keep walking ${dir} until there is no ${dir} child.`,
      `The ${which}imum is ${extremeKey(r.model.root, dir) ?? '—'}: the ${dir}-most node. Cost: O(h).`,
    );
  }

  private extremeRaw(model: TreeModel, which: 'min' | 'max'): Result {
    const t = work(model);
    const tr = this.tracer(t);
    const code = BST_CODE[which];
    const side = which === 'min' ? 'left' : 'right';
    let cur = t.root;
    if (!cur) {
      tr.snap('The tree is empty.', 1);
      return this.done(tr, t, code, false);
    }
    const path: number[] = [];
    tr.snap(`Start at the root and keep going ${side}.`, 1, mk([cur.id, 'active']), {
      cur: cur.key,
    });
    while (cur[side]) {
      path.push(cur.id);
      cur = cur[side]!;
      tr.snap(`Move ${side} to ${cur.key}.`, 3, pathMarks(path, [cur.id, 'active']), {
        cur: cur.key,
      });
    }
    tr.snap(
      `No ${side} child – the ${which} is ${cur.key}.`,
      4,
      pathMarks(path, [cur.id, 'found']),
      { [which]: cur.key },
    );
    return this.done(tr, t, code, true);
  }

  traverse(model: TreeModel, kind: Traversal): Result {
    const r = this.traverseRaw(model, kind);
    return bookend(
      r,
      INTRO[kind],
      `${label(kind)} visited all ${countNodes(r.model.root)} nodes exactly once – O(n) time.${kind === 'inorder' ? ' Notice the output is sorted: that is the BST property at work!' : ''}`,
    );
  }

  private traverseRaw(model: TreeModel, kind: Traversal): Result {
    const t = work(model);
    const out: BNode[] = [];
    const visited = new Set<number>();
    const rows = (queue?: BNode[]): CellRow[] => {
      const r: CellRow[] = [
        {
          label: 'visit order',
          cells: out.map((n, i) => ({
            id: `o${n.id}`,
            value: n.key,
            state: (i === out.length - 1 ? 'new' : 'sorted') as VisualState,
          })),
        },
      ];
      if (queue)
        r.push({
          label: 'queue',
          cells: queue.map((n) => ({
            id: `q${n.id}`,
            value: n.key,
            state: 'frontier' as VisualState,
          })),
        });
      return r;
    };
    const marks = (...extra: [number | undefined, VisualState][]) =>
      mk(...[...visited].map<[number, VisualState]>((id) => [id, 'visited']), ...extra);
    // level-order uses a queue; the other three are recursive
    const calls = kind === 'levelorder' ? undefined : new CallTracker();
    const tr = new Tracer((m, r) => treeView(t.root, { marks: m, rows: r ?? rows() }), calls);
    const code = BST_CODE[kind];
    const visit = (n: BNode, line: number) => {
      out.push(n);
      visited.add(n.id);
      tr.snap(`Visit ${n.key} → output.`, line, marks([n.id, 'found']), {
        node: n.key,
        output: out.map((x) => x.key).join(' '),
      });
    };

    if (kind === 'levelorder') {
      const queue: BNode[] = t.root ? [t.root] : [];
      tr.snap(
        'Start with the root in the queue.',
        1,
        marks([t.root?.id, 'frontier']),
        { queued: queue.length },
        rows(queue),
      );
      while (queue.length) {
        const n = queue.shift()!;
        out.push(n);
        visited.add(n.id);
        tr.snap(
          `Dequeue and visit ${n.key}.`,
          3,
          marks([n.id, 'found']),
          { node: n.key, queued: queue.length },
          rows(queue),
        );
        if (n.left) {
          queue.push(n.left);
          tr.snap(
            `Enqueue left child ${n.left.key}.`,
            4,
            marks([n.left.id, 'frontier']),
            { node: n.key, queued: queue.length },
            rows(queue),
          );
        }
        if (n.right) {
          queue.push(n.right);
          tr.snap(
            `Enqueue right child ${n.right.key}.`,
            5,
            marks([n.right.id, 'frontier']),
            { node: n.key, queued: queue.length },
            rows(queue),
          );
        }
      }
    } else {
      const lines = { inorder: [2, 3, 4], preorder: [3, 2, 4], postorder: [2, 4, 3] }[kind];
      const rec = (n: BNode | null, depth: number) => {
        if (!n) return;
        calls?.enter(`${kind}(${n.key})`, String(n.key));
        tr.snap(`Enter ${n.key} (depth ${depth}).`, 0, marks([n.id, 'active']), {
          node: n.key,
          depth,
        });
        const steps: (() => void)[] = [];
        steps[lines[0]] = () => {
          if (n.left) rec(n.left, depth + 1);
        };
        steps[lines[1]] = () => visit(n, lines[1]);
        steps[lines[2]] = () => {
          if (n.right) rec(n.right, depth + 1);
        };
        // run in pseudocode order (lines 2, 3, 4)
        steps[2]();
        steps[3]();
        steps[4]();
        calls?.exit('subtree done');
      };
      rec(t.root, 0);
    }
    tr.snap(`${label(kind)} complete: ${out.map((n) => n.key).join(', ')}.`, 0, marks(), {
      output: out.map((n) => n.key).join(' '),
    });
    return this.done(tr, t, code, true);
  }

  private tracer(t: WorkTree): Tracer {
    return new Tracer((marks, rows) => treeView(t.root, { marks, rows }));
  }

  private done(tr: Tracer, t: WorkTree, code: readonly string[], ok: boolean): Result {
    return { frames: tr.frames(), model: { root: t.root, nextId: t.nextId }, code, ok };
  }
}

const label = (k: Traversal) =>
  ({
    inorder: 'In-order',
    preorder: 'Pre-order',
    postorder: 'Post-order',
    levelorder: 'Level-order',
  })[k];

const INTRO: Record<Traversal, string> = {
  inorder:
    'In-order = Left subtree, then the Node, then the Right subtree. On a BST this lists keys in ascending order.',
  preorder:
    'Pre-order = Node first, then Left, then Right. Parents come before children, which is how you copy/serialize a tree.',
  postorder:
    'Post-order = Left, Right, then the Node. Children are handled before parents – handy for deleting or evaluating a tree.',
  levelorder:
    'Level-order (breadth-first) visits the tree row by row using a queue: first in, first out.',
};

function countNodes(n: BNode | null): number {
  return n ? 1 + countNodes(n.left) + countNodes(n.right) : 0;
}

function depthOf(n: BNode | null, key: number, d = 0): number {
  if (!n) return -1;
  if (n.key === key) return d;
  return depthOf(key < n.key ? n.left : n.right, key, d + 1);
}

function extremeKey(n: BNode | null, dir: 'left' | 'right'): number | undefined {
  if (!n) return undefined;
  while (n[dir]) n = n[dir]!;
  return n.key;
}
