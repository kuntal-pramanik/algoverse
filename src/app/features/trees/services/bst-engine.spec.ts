import { TestBed } from '@angular/core/testing';
import { inorderKeys, size } from './binary-tree';
import { BST_CODE, BST_SEED, BstEngine } from './bst-engine';
import { expectValidFrames, isBst } from './tree-invariants.spec-helpers';

describe('BstEngine', () => {
  it('shows the recursion of depth-first traversals, but not of level-order', () => {
    const e = TestBed.inject(BstEngine);
    const m = e.seed([4, 2, 6, 1, 3]);
    for (const kind of ['inorder', 'preorder', 'postorder'] as const) {
      const { frames } = e.traverse(m, kind);
      expect(frames.at(-1)!.calls).toMatchObject({ size: 5, stack: [] });
      expect(Math.max(...frames.map((f) => f.calls!.stack.length))).toBe(3);
    }
    expect(e.traverse(m, 'levelorder').frames.every((f) => !f.calls)).toBe(true);
  });

  let engine: BstEngine;
  beforeEach(() => (engine = TestBed.inject(BstEngine)));

  it('seeds a valid BST', () => {
    const m = engine.seed();
    expect(isBst(m.root)).toBe(true);
    expect(inorderKeys(m.root)).toEqual([...BST_SEED].sort((a, b) => a - b));
  });

  it('inserts keeping order and rejects duplicates', () => {
    const m = engine.seed();
    const r = engine.insert(m, 45);
    expect(r.ok).toBe(true);
    expect(isBst(r.model.root)).toBe(true);
    expect(size(r.model.root)).toBe(size(m.root) + 1);
    expectValidFrames(r.frames, BST_CODE.insert.length);
    expect(size(m.root)).toBe(BST_SEED.length); // original untouched
    expect(engine.insert(m, 50).ok).toBe(false);
  });

  it('searches', () => {
    const m = engine.seed();
    expect(engine.search(m, 65).ok).toBe(true);
    expect(engine.search(m, 66).ok).toBe(false);
  });

  it('deletes leaf, one-child and two-children nodes', () => {
    let m = engine.seed();
    for (const k of [85, 80, 30, 50]) {
      const r = engine.delete(m, k);
      expect(r.ok).toBe(true);
      expect(isBst(r.model.root)).toBe(true);
      expect(inorderKeys(r.model.root)).not.toContain(k);
      expectValidFrames(r.frames, BST_CODE.delete.length);
      m = r.model;
    }
    expect(engine.delete(m, 999).ok).toBe(false);
  });

  it('finds min and max', () => {
    const m = engine.seed();
    expect(engine.extreme(m, 'min').frames.at(-1)!.note).toContain('20');
    expect(engine.extreme(m, 'max').frames.at(-1)!.note).toContain('85');
  });

  it('traverses in every order', () => {
    const m = engine.seed([2, 1, 3]);
    const out = (k: 'inorder' | 'preorder' | 'postorder' | 'levelorder') =>
      engine
        .traverse(m, k)
        .frames.at(-1)!
        .state.rows![0].cells.map((c) => c.value);
    expect(out('inorder')).toEqual([1, 2, 3]);
    expect(out('preorder')).toEqual([2, 1, 3]);
    expect(out('postorder')).toEqual([1, 3, 2]);
    expect(out('levelorder')).toEqual([2, 1, 3]);
  });
});
