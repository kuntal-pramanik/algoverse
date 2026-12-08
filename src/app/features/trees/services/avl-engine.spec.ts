import { TestBed } from '@angular/core/testing';
import { BNode, TreeModel } from '../models/tree';
import { AVL_CODE, AvlEngine } from './avl-engine';
import { heightOf, inorderKeys } from './binary-tree';
import { expectValidFrames, isBst } from './tree-invariants.spec-helpers';

function balanced(n: BNode | null): boolean {
  if (!n) return true;
  const ok = Math.abs(heightOf(n.left) - heightOf(n.right)) <= 1 && n.height === heightOf(n);
  return ok && balanced(n.left) && balanced(n.right);
}

describe('AvlEngine', () => {
  let engine: AvlEngine;
  beforeEach(() => (engine = TestBed.inject(AvlEngine)));

  it('stays balanced for ascending inserts (RR rotations)', () => {
    const m = engine.seed([1, 2, 3, 4, 5, 6, 7]);
    expect(balanced(m.root)).toBe(true);
    expect(m.root!.height).toBe(3);
    expect(isBst(m.root)).toBe(true);
  });

  it('handles LL, LR and RL cases', () => {
    for (const keys of [
      [3, 2, 1],
      [3, 1, 2],
      [1, 3, 2],
    ]) {
      const m = engine.seed(keys);
      expect(m.root!.key).toBe(2);
      expect(balanced(m.root)).toBe(true);
    }
    const r = engine.insert(engine.seed([3, 1]), 2);
    expect(r.frames.some((f) => f.vars?.['rotation'] === 'LR')).toBe(true);
    expectValidFrames(r.frames, AVL_CODE.insert.length);
  });

  it('deletes and rebalances', () => {
    let m: TreeModel = engine.seed([40, 20, 60, 10, 30, 50, 70, 25, 5, 1]);
    for (const k of [70, 60, 40, 20]) {
      const r = engine.delete(m, k);
      expect(r.ok).toBe(true);
      m = r.model;
      expect(balanced(m.root)).toBe(true);
      expect(isBst(m.root)).toBe(true);
      expect(inorderKeys(m.root)).not.toContain(k);
    }
    expect(engine.delete(m, 999).ok).toBe(false);
  });
});
