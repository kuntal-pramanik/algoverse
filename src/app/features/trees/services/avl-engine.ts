import { Injectable } from '@angular/core';
import { VisualState } from '../../../shared/visual/visual-state';
import { BNode, OpResult, TreeModel, TreeState } from '../models/tree';
import {
  Marks,
  Tracer,
  WorkTree,
  bookend,
  mk,
  newNode,
  pathMarks,
  replaceChild,
  treeView,
  work,
} from './binary-tree';

const REBALANCE = [
  '  for each ancestor a, bottom-up:',
  '    a.height ← 1 + max(h(a.left), h(a.right))',
  '    bf ← h(a.left) − h(a.right)',
  '    if bf > 1 and bf(a.left) ≥ 0: rotateRight(a)          ▸ LL',
  '    if bf > 1 and bf(a.left) < 0: rotateLeft(a.left); rotateRight(a)  ▸ LR',
  '    if bf < −1 and bf(a.right) ≤ 0: rotateLeft(a)         ▸ RR',
  '    if bf < −1 and bf(a.right) > 0: rotateRight(a.right); rotateLeft(a) ▸ RL',
];

export const AVL_CODE = {
  insert: ['insert(key): walk down like a BST', '  attach new leaf (height 1)', ...REBALANCE],
  delete: [
    'delete(key): BST delete (leaf / one child / successor)',
    '  unlink the removed node',
    ...REBALANCE,
  ],
};

const L = { walk: 0, attach: 1, loop: 2, height: 3, bf: 4, LL: 5, LR: 6, RR: 7, RL: 8 } as const;

export const AVL_SEED = [40, 20, 60, 10, 30, 50, 70, 25];

const h = (n: BNode | null) => (n ? n.height : 0);
const bf = (n: BNode | null) => (n ? h(n.left) - h(n.right) : 0);
const upd = (n: BNode) => (n.height = 1 + Math.max(h(n.left), h(n.right)));

function rotR(y: BNode): BNode {
  const x = y.left!;
  y.left = x.right;
  x.right = y;
  upd(y);
  upd(x);
  return x;
}

function rotL(x: BNode): BNode {
  const y = x.right!;
  x.right = y.left;
  y.left = x;
  upd(x);
  upd(y);
  return y;
}

type Result = OpResult<TreeModel>;

/** Self-balancing AVL tree with animated rotations. */
@Injectable({ providedIn: 'root' })
export class AvlEngine {
  seed(keys: readonly number[] = AVL_SEED): TreeModel {
    let m: TreeModel = { root: null, nextId: 1 };
    for (const k of keys) m = this.insert(m, k).model;
    return m;
  }

  view(model: TreeModel, marks?: Marks): TreeState {
    return treeView(model.root, { marks, sub: (n) => `h${n.height} · bf ${bf(n)}` });
  }

  insert(model: TreeModel, key: number): Result {
    const r = this.insertRaw(model, key);
    return bookend(
      r,
      `Goal: insert ${key}. An AVL tree is a BST that keeps itself balanced: for every node, the heights of its left and right subtrees may differ by at most 1 (the balance factor bf ∈ {−1, 0, 1}). We insert like a normal BST, then walk back up fixing any node whose bf becomes ±2 with a rotation.`,
      r.ok
        ? `Done. Rotations kept the height at ${r.model.root?.height ?? 0}, so search, insert and delete stay O(log n) – a plain BST could have degenerated into a linked list.`
        : `${key} was already in the tree – nothing changed.`,
    );
  }

  private insertRaw(model: TreeModel, key: number): Result {
    const t = work(model);
    const tr = this.tracer(t);
    const code = AVL_CODE.insert;
    const path: BNode[] = [];
    if (!t.root) {
      t.root = newNode(t, key);
      tr.snap(`Empty tree – ${key} becomes the root.`, L.attach, mk([t.root.id, 'new']), { key });
      return { frames: tr.frames(), model: t, code, ok: true };
    }
    let cur: BNode | null = t.root;
    while (cur) {
      if (key === cur.key) {
        tr.snap(`${key} already exists – nothing to insert.`, L.walk, mk([cur.id, 'swap']), {
          key,
        });
        return { frames: tr.frames(), model: t, code, ok: false };
      }
      const left: boolean = key < cur.key;
      tr.snap(
        `${key} ${left ? '<' : '>'} ${cur.key} → go ${left ? 'left (smaller keys)' : 'right (larger keys)'}, exactly like a BST.`,
        L.walk,
        pathMarks(
          path.map((p) => p.id),
          [cur.id, 'compare'],
        ),
        { key, cur: cur.key },
      );
      path.push(cur);
      cur = left ? cur.left : cur.right;
    }
    const parent = path[path.length - 1];
    const n = newNode(t, key);
    if (key < parent.key) parent.left = n;
    else parent.right = n;
    tr.snap(`Attach ${key} as a leaf under ${parent.key}.`, L.attach, mk([n.id, 'new']), {
      key,
      parent: parent.key,
    });
    this.rebalance(t, path, tr);
    return { frames: tr.frames(), model: t, code, ok: true };
  }

  delete(model: TreeModel, key: number): Result {
    const r = this.deleteRaw(model, key);
    return bookend(
      r,
      `Goal: delete ${key}. First we delete exactly like in a BST, then walk back up the path: removing a node can make an ancestor too short on one side (bf = ±2), which a rotation repairs.`,
      r.ok
        ? `Deleted ${key}; every node is balanced again (height ${r.model.root?.height ?? 0}).`
        : `${key} was not found – nothing changed.`,
    );
  }

  private deleteRaw(model: TreeModel, key: number): Result {
    const t = work(model);
    const tr = this.tracer(t);
    const code = AVL_CODE.delete;
    const path: BNode[] = [];
    let cur = t.root;
    while (cur && cur.key !== key) {
      const left = key < cur.key;
      tr.snap(
        `Looking for ${key}: go ${left ? 'left' : 'right'} of ${cur.key}.`,
        L.walk,
        pathMarks(
          path.map((p) => p.id),
          [cur.id, 'compare'],
        ),
        { key, cur: cur.key },
      );
      path.push(cur);
      cur = left ? cur.left : cur.right;
    }
    if (!cur) {
      tr.snap(`${key} is not in the tree.`, L.walk, pathMarks(path.map((p) => p.id)), { key });
      return { frames: tr.frames(), model: t, code, ok: false };
    }
    const node = cur;
    const parent = path[path.length - 1] ?? null;
    if (node.left && node.right) {
      path.push(node);
      let sp = node;
      let s = node.right;
      while (s.left) {
        path.push(s);
        sp = s;
        s = s.left;
      }
      if (sp !== node) path.push(sp);
      // path must not contain duplicates; ensure `sp` was not pushed twice
      const uniq = [...new Set(path)];
      path.length = 0;
      path.push(...uniq);
      tr.snap(
        `${key} has two children – copy successor ${s.key} into it, then remove the successor.`,
        L.walk,
        mk([node.id, 'swap'], [s.id, 'pivot']),
        { key, succ: s.key },
      );
      node.key = s.key;
      replaceChild(t, sp, s, s.right);
      tr.snap(`Successor node removed.`, L.attach, mk([node.id, 'new']), { key, succ: node.key });
    } else {
      const child = node.left ?? node.right;
      tr.snap(
        `Remove ${key}${child ? ` and lift its child ${child.key}` : ' (leaf)'}.`,
        L.walk,
        mk([node.id, 'removed'], [child?.id, 'active']),
        { key },
      );
      replaceChild(t, parent, node, child);
      tr.snap(`${key} unlinked.`, L.attach, mk([child?.id, 'found']), { key });
    }
    this.rebalance(t, path, tr);
    return { frames: tr.frames(), model: t, code, ok: true };
  }

  /** Walks back up `path` updating heights and rotating where |bf| > 1. */
  private rebalance(t: WorkTree, path: BNode[], tr: Tracer): void {
    for (let i = path.length - 1; i >= 0; i--) {
      const a = path[i];
      upd(a);
      const b = bf(a);
      const hot: VisualState = Math.abs(b) > 1 ? 'swap' : 'active';
      tr.snap(
        `Update ${a.key}: height = ${a.height}, balance factor = ${h(a.left)} − ${h(a.right)} = ${b}${Math.abs(b) > 1 ? ' → unbalanced!' : ''}.`,
        Math.abs(b) > 1 ? L.bf : L.height,
        mk([a.id, hot]),
        { node: a.key, 'h(L)': h(a.left), 'h(R)': h(a.right), height: a.height, bf: b },
      );
      if (Math.abs(b) <= 1) continue;
      let sub: BNode;
      let kind: 'LL' | 'LR' | 'RR' | 'RL';
      const attach = (s: BNode) => replaceChild(t, path[i - 1] ?? null, a, s);
      if (b > 1) {
        const lb = bf(a.left);
        if (lb >= 0) {
          kind = 'LL';
          tr.snap(
            `LL case (bf(left) = ${lb}) → single right rotation at ${a.key}.`,
            L.LL,
            mk([a.id, 'swap'], [a.left!.id, 'pivot']),
            { node: a.key, bf: b, rotation: 'LL' },
          );
        } else {
          kind = 'LR';
          tr.snap(
            `LR case (bf(left) = ${lb}) → rotate ${a.left!.key} left first.`,
            L.LR,
            mk([a.id, 'swap'], [a.left!.id, 'pivot']),
            { node: a.key, bf: b, rotation: 'LR' },
          );
          a.left = rotL(a.left!);
          tr.snap(
            `Now it is an LL shape – rotate ${a.key} right.`,
            L.LR,
            mk([a.id, 'swap'], [a.left.id, 'pivot']),
            { node: a.key, rotation: 'LR' },
          );
        }
        sub = rotR(a);
      } else {
        const rb = bf(a.right);
        if (rb <= 0) {
          kind = 'RR';
          tr.snap(
            `RR case (bf(right) = ${rb}) → single left rotation at ${a.key}.`,
            L.RR,
            mk([a.id, 'swap'], [a.right!.id, 'pivot']),
            { node: a.key, bf: b, rotation: 'RR' },
          );
        } else {
          kind = 'RL';
          tr.snap(
            `RL case (bf(right) = ${rb}) → rotate ${a.right!.key} right first.`,
            L.RL,
            mk([a.id, 'swap'], [a.right!.id, 'pivot']),
            { node: a.key, bf: b, rotation: 'RL' },
          );
          a.right = rotR(a.right!);
          tr.snap(
            `Now it is an RR shape – rotate ${a.key} left.`,
            L.RL,
            mk([a.id, 'swap'], [a.right.id, 'pivot']),
            { node: a.key, rotation: 'RL' },
          );
        }
        sub = rotL(a);
      }
      attach(sub);
      tr.snap(
        `${kind} rotation done – ${sub.key} is the new subtree root (bf ${bf(sub)}).`,
        L[kind],
        mk([sub.id, 'found'], [a.id, 'active']),
        { node: sub.key, bf: bf(sub), rotation: kind },
      );
      path[i] = sub;
    }
    tr.snap('Tree is balanced: every node has |bf| ≤ 1.', L.loop, new Map(), {});
  }

  private tracer(t: WorkTree): Tracer {
    return new Tracer((marks) => this.view(t, marks));
  }
}
