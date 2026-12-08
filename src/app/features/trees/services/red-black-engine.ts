import { Injectable } from '@angular/core';
import { BNode, OpResult, TreeModel, TreeState } from '../models/tree';
import {
  Marks,
  Tracer,
  WorkTree,
  bookend,
  linkParents,
  mk,
  newNode,
  pathMarks,
  treeView,
  work,
} from './binary-tree';

export const RB_CODE = {
  insert: [
    'insert(key): BST insert, colour the new node z RED',
    'while z.parent is RED',
    '  uncle ← sibling of z.parent',
    '  if uncle is RED:  ▸ case 1',
    '    parent, uncle ← BLACK; grandparent ← RED; z ← grandparent',
    '  else if z is an inner child:  ▸ case 2',
    '    z ← parent; rotate z toward the outside',
    '  else:  ▸ case 3',
    '    parent ← BLACK; grandparent ← RED; rotate grandparent',
    'root ← BLACK',
  ],
  search: [
    'search(key):',
    '  cur ← root',
    '  while cur ≠ null and cur.key ≠ key',
    '    cur ← key < cur.key ? cur.left : cur.right',
    '  return cur',
  ],
};

export const RB_SEED = [10, 20, 30, 15, 25, 5, 1, 40];

const isRed = (n: BNode | null | undefined) => !!n && n.color === 'red';

type Result = OpResult<TreeModel>;

/** Red-Black tree insertion with recolouring and rotations. */
@Injectable({ providedIn: 'root' })
export class RedBlackEngine {
  seed(keys: readonly number[] = RB_SEED): TreeModel {
    let m: TreeModel = { root: null, nextId: 1 };
    for (const k of keys) m = this.insertRaw(m, k).model;
    return m;
  }

  view(model: TreeModel, marks?: Marks): TreeState {
    return treeView(model.root, { marks, tint: (n) => n.color ?? 'black' });
  }

  insert(model: TreeModel, key: number): Result {
    const r = this.insertRaw(model, key);
    return bookend(
      r,
      `Goal: insert ${key}. A Red-Black tree is a BST where every node is red or black and: (1) the root is black, (2) a red node never has a red child, (3) every path from a node down to an empty link has the same number of black nodes. These rules keep the height ≤ 2·log₂(n+1).`,
      r.ok
        ? `All rules hold again: root is black, no red–red parent/child pair, equal black-heights. Insert cost: O(log n) with at most 2 rotations.`
        : `${key} already exists – nothing changed.`,
    );
  }

  search(model: TreeModel, key: number): Result {
    const t = this.copy(model);
    const tr = this.tracer(t);
    const path: number[] = [];
    let cur = t.root;
    tr.snap(
      `Searching works exactly like in any BST – colours only matter when the tree changes.`,
      1,
      mk([cur?.id, 'active']),
      { key },
    );
    while (cur && cur.key !== key) {
      const left = key < cur.key;
      tr.snap(
        `${key} ${left ? '<' : '>'} ${cur.key} → go ${left ? 'left' : 'right'}.`,
        3,
        pathMarks(path, [cur.id, 'compare']),
        { key, cur: cur.key },
      );
      path.push(cur.id);
      cur = left ? cur.left : cur.right;
    }
    const ok = !!cur;
    tr.snap(
      ok ? `Found ${key}.` : `${key} is not in the tree.`,
      4,
      pathMarks(path, [cur?.id, 'found']),
      { key, found: ok },
    );
    return bookend(
      { frames: tr.frames(), model: t, code: RB_CODE.search, ok },
      `Goal: find ${key}. Because the tree is balanced, this takes at most about 2·log₂ n comparisons.`,
      ok ? `${key} found after ${path.length + 1} comparisons.` : `${key} is absent.`,
    );
  }

  private insertRaw(model: TreeModel, key: number): Result {
    const t = this.copy(model);
    const tr = this.tracer(t);
    const code = RB_CODE.insert;
    let parent: BNode | null = null;
    let cur = t.root;
    const path: number[] = [];
    while (cur) {
      if (cur.key === key) {
        tr.snap(`${key} already exists.`, 0, pathMarks(path, [cur.id, 'swap']), { key });
        return { frames: tr.frames(), model: t, code, ok: false };
      }
      const left = key < cur.key;
      tr.snap(
        `BST step: ${key} ${left ? '<' : '>'} ${cur.key} → go ${left ? 'left' : 'right'}.`,
        0,
        pathMarks(path, [cur.id, 'compare']),
        { key, cur: cur.key },
      );
      path.push(cur.id);
      parent = cur;
      cur = left ? cur.left : cur.right;
    }
    let z: BNode = { ...newNode(t, key), color: 'red', parent };
    if (!parent) t.root = z;
    else if (key < parent.key) parent.left = z;
    else parent.right = z;
    tr.snap(
      `Attach ${key} and colour it RED (adding a red node never changes black-heights, so only rule 2 can break).`,
      0,
      mk([z.id, 'new']),
      { key, color: 'red' },
    );

    while (isRed(z.parent)) {
      const p = z.parent!;
      const g = p.parent!;
      const parentIsLeft = p === g.left;
      const u = parentIsLeft ? g.right : g.left;
      tr.snap(
        `Problem: ${z.key} and its parent ${p.key} are both red (rule 2). Look at the uncle${u ? ` ${u.key}` : ' (empty = black)'}.`,
        2,
        mk([z.id, 'swap'], [p.id, 'swap'], [u?.id, 'compare'], [g.id, 'active']),
        {
          z: z.key,
          parent: p.key,
          uncle: u ? u.key : 'nil',
          grandparent: g.key,
          'uncle colour': isRed(u) ? 'red' : 'black',
        },
      );
      if (isRed(u)) {
        p.color = 'black';
        u!.color = 'black';
        g.color = 'red';
        tr.snap(
          `Case 1 – red uncle: recolour parent & uncle BLACK and grandparent ${g.key} RED. Black-heights stay equal; the problem may move up to ${g.key}.`,
          4,
          mk([p.id, 'found'], [u!.id, 'found'], [g.id, 'active']),
          { case: 1, z: g.key },
        );
        z = g;
        continue;
      }
      const inner = parentIsLeft ? z === p.right : z === p.left;
      if (inner) {
        tr.snap(
          `Case 2 – black uncle and ${z.key} is an inner child: rotate ${p.key} ${parentIsLeft ? 'left' : 'right'} to turn it into case 3.`,
          6,
          mk([z.id, 'pivot'], [p.id, 'swap']),
          { case: 2, rotation: parentIsLeft ? 'left' : 'right' },
        );
        z = p;
        if (parentIsLeft) this.rotL(t, z);
        else this.rotR(t, z);
        tr.snap(
          `Rotated – now ${z.key} is an outer child.`,
          6,
          mk([z.id, 'swap'], [z.parent?.id, 'pivot']),
          { case: 2 },
        );
      }
      const p2 = z.parent!;
      const g2 = p2.parent!;
      p2.color = 'black';
      g2.color = 'red';
      tr.snap(
        `Case 3 – black uncle, outer child: colour parent ${p2.key} BLACK, grandparent ${g2.key} RED and rotate ${g2.key} ${parentIsLeft ? 'right' : 'left'}.`,
        8,
        mk([p2.id, 'pivot'], [g2.id, 'swap']),
        { case: 3, rotation: parentIsLeft ? 'right' : 'left' },
      );
      if (parentIsLeft) this.rotR(t, g2);
      else this.rotL(t, g2);
      tr.snap(
        `Rotation done – ${p2.key} now sits where ${g2.key} was, and no red–red pair remains here.`,
        8,
        mk([p2.id, 'found']),
        { case: 3 },
      );
    }
    if (isRed(t.root)) {
      t.root!.color = 'black';
      tr.snap(
        `Rule 1: the root must be black → recolour ${t.root!.key} black.`,
        9,
        mk([t.root!.id, 'found']),
        {},
      );
    } else {
      tr.snap('The root is black and no red node has a red child – fixed.', 9, new Map(), {});
    }
    return { frames: tr.frames(), model: t, code, ok: true };
  }

  private rotL(t: WorkTree, x: BNode): void {
    const y = x.right!;
    x.right = y.left;
    if (y.left) y.left.parent = x;
    y.parent = x.parent;
    if (!x.parent) t.root = y;
    else if (x === x.parent.left) x.parent.left = y;
    else x.parent.right = y;
    y.left = x;
    x.parent = y;
  }

  private rotR(t: WorkTree, x: BNode): void {
    const y = x.left!;
    x.left = y.right;
    if (y.right) y.right.parent = x;
    y.parent = x.parent;
    if (!x.parent) t.root = y;
    else if (x === x.parent.right) x.parent.right = y;
    else x.parent.left = y;
    y.right = x;
    x.parent = y;
  }

  private copy(model: TreeModel): WorkTree {
    const t = work(model);
    linkParents(t.root);
    return t;
  }

  private tracer(t: WorkTree): Tracer {
    return new Tracer((marks) => this.view(t, marks));
  }
}
