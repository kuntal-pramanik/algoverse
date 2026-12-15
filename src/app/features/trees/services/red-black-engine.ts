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
  replaceChild,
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
  delete: [
    'delete(key): find it; with two children, copy the successor up and delete that node instead',
    'y ← node to unlink, x ← its only child (or empty)',
    'if y is RED: unlink it – done',
    'if x is RED: x takes y’s place, colour it BLACK – done',
    'else x’s side is one black short: while x ≠ root and x is BLACK',
    '  sibling RED:  ▸ case 1 – swap colours with parent, rotate parent toward x',
    '  sibling’s children BLACK:  ▸ case 2 – sibling ← RED; x ← parent',
    '  only the inner nephew RED:  ▸ case 3 – rotate sibling away from x',
    '  outer nephew RED:  ▸ case 4 – recolour, rotate parent toward x – done',
    'x ← BLACK',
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

/** Red-Black tree insertion and deletion with recolouring and rotations. */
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

  delete(model: TreeModel, key: number): Result {
    const r = this.deleteRaw(model, key);
    return bookend(
      r,
      `Goal: delete ${key}. Unlinking a red node is harmless. Unlinking a black node leaves its paths one black node short (rule 3), so we borrow or move blackness until every path matches again.`,
      r.ok
        ? `${key} deleted and all rules hold: black root, no red–red pair, equal black-heights. Cost: O(log n) with at most 3 rotations.`
        : `${key} was not found – nothing changed.`,
    );
  }

  private deleteRaw(model: TreeModel, key: number): Result {
    const t = this.copy(model);
    const tr = this.tracer(t);
    const code = RB_CODE.delete;
    const path: number[] = [];
    let node = t.root;
    while (node && node.key !== key) {
      const left = key < node.key;
      tr.snap(
        `Looking for ${key}: ${key} ${left ? '<' : '>'} ${node.key} → go ${left ? 'left' : 'right'}.`,
        0,
        pathMarks(path, [node.id, 'compare']),
        { key, cur: node.key },
      );
      path.push(node.id);
      node = left ? node.left : node.right;
    }
    if (!node) {
      tr.snap(`${key} is not in the tree – nothing to delete.`, 0, pathMarks(path), { key });
      return { frames: tr.frames(), model: t, code, ok: false };
    }

    // y is the node that really leaves the tree; it has at most one child
    let y = node;
    if (node.left && node.right) {
      y = node.right;
      while (y.left) y = y.left;
      tr.snap(
        `Found ${key}, but it has two children. Its successor ${y.key} (smallest key on the right) has at most one, so it is easier to remove.`,
        0,
        mk([node.id, 'swap'], [y.id, 'pivot']),
        { key, successor: y.key },
      );
      node.key = y.key;
      tr.snap(
        `Copy ${y.key} into the node that held ${key} (its colour stays). Now remove the old ${y.key}.`,
        0,
        mk([node.id, 'new'], [y.id, 'removed']),
        { key, successor: y.key },
      );
    } else {
      tr.snap(
        `Found ${key}. It has at most one child, so it can be unlinked directly.`,
        1,
        mk([node.id, 'removed']),
        { key, colour: node.color ?? 'black' },
      );
    }

    const yRed = isRed(y);
    let x = y.left ?? y.right;
    let p = y.parent ?? null;
    replaceChild(t, p, y, x);
    if (x) x.parent = p;
    if (yRed) {
      tr.snap(
        `The unlinked node was RED – no path lost a black node, so no rule is broken.`,
        2,
        mk([p?.id, 'found']),
        { key, 'removed colour': 'red' },
      );
      return { frames: tr.frames(), model: t, code, ok: true };
    }
    if (x && isRed(x)) {
      x.color = 'black';
      tr.snap(
        `The unlinked node was BLACK, but its child ${x.key} is red: ${x.key} moves up and turns BLACK, replacing the lost black node.`,
        3,
        mk([x.id, 'found']),
        { key, 'removed colour': 'black', x: x.key },
      );
      return { frames: tr.frames(), model: t, code, ok: true };
    }

    const name = (n: BNode | null) => (n ? String(n.key) : 'the empty spot');
    while (p && !isRed(x)) {
      const onLeft: boolean = p.left === x;
      const side = onLeft ? 'left' : 'right';
      const away = onLeft ? 'right' : 'left';
      // x's side is one black short, so the other side cannot be empty
      let w = (onLeft ? p.right : p.left)!;
      tr.snap(
        `Paths through ${name(x)} (${side} of ${p.key}) are one black node short. Look at the sibling ${w.key}, which is ${w.color}.`,
        4,
        mk([x?.id, 'swap'], [p.id, 'active'], [w.id, 'compare']),
        { x: x ? x.key : 'nil', parent: p.key, sibling: w.key, 'sibling colour': w.color ?? '' },
      );
      if (isRed(w)) {
        w.color = 'black';
        p.color = 'red';
        this.rotate(t, p, onLeft);
        const next = (onLeft ? p.right : p.left)!;
        tr.snap(
          `Case 1 – red sibling: colour ${w.key} BLACK and ${p.key} RED, then rotate ${p.key} ${side}. The new sibling ${next.key} is black, so another case applies.`,
          5,
          mk([w.id, 'pivot'], [p.id, 'active'], [next.id, 'compare']),
          { case: 1, rotation: side, sibling: next.key },
        );
        w = next;
      }
      let outer = onLeft ? w.right : w.left;
      const inner = onLeft ? w.left : w.right;
      if (!isRed(outer) && !isRed(inner)) {
        w.color = 'red';
        const red = isRed(p);
        tr.snap(
          `Case 2 – black sibling without red children: colour ${w.key} RED, so both sides of ${p.key} are equally short. ${red ? `${p.key} is red, so turning it black will fix both.` : p.parent ? `Continue from ${p.key}.` : `${p.key} is the root, so every path is equal again.`}`,
          6,
          mk([w.id, 'swap'], [p.id, 'active']),
          { case: 2, x: p.key },
        );
        x = p;
        p = x.parent ?? null;
        continue;
      }
      if (!isRed(outer)) {
        inner!.color = 'black';
        w.color = 'red';
        this.rotate(t, w, !onLeft);
        tr.snap(
          `Case 3 – only the inner nephew ${inner!.key} is red: swap its colour with ${w.key} and rotate ${w.key} ${away}. Now the outer nephew is red – case 4.`,
          7,
          mk([inner!.id, 'pivot'], [w.id, 'swap']),
          { case: 3, rotation: away },
        );
        outer = w;
        w = inner!;
      }
      w.color = p.color;
      p.color = 'black';
      outer!.color = 'black';
      this.rotate(t, p, onLeft);
      tr.snap(
        `Case 4 – red outer nephew ${outer!.key}: ${w.key} takes ${p.key}'s colour, ${p.key} and ${outer!.key} turn BLACK, rotate ${p.key} ${side}. The short side gains a black node – done.`,
        8,
        mk([w.id, 'pivot'], [p.id, 'found'], [outer!.id, 'found']),
        { case: 4, rotation: side },
      );
      return { frames: tr.frames(), model: t, code, ok: true };
    }
    if (x && isRed(x)) {
      x.color = 'black';
      tr.snap(
        `${x.key} is red: colour it BLACK. That adds the missing black node to every path below it.`,
        9,
        mk([x.id, 'found']),
        { x: x.key },
      );
    } else {
      tr.snap(
        x
          ? `${x.key} is the root: every path is now shorter by the same one black node, so rule 3 holds.`
          : 'The last node is gone – the tree is empty.',
        9,
        mk([x?.id, 'found']),
        {},
      );
    }
    return { frames: tr.frames(), model: t, code, ok: true };
  }

  private rotate(t: WorkTree, n: BNode, left: boolean): void {
    if (left) this.rotL(t, n);
    else this.rotR(t, n);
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
