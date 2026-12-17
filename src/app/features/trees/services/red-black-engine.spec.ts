import { TestBed } from '@angular/core/testing';
import { shuffle } from '../../../shared/random/seeded-random';
import { BNode } from '../models/tree';
import { inorderKeys } from './binary-tree';
import { RB_CODE, RedBlackEngine } from './red-black-engine';
import { expectValidFrames, isBst } from './tree-invariants.spec-helpers';

/** Returns black-height or -1 when a rule is broken. */
function blackHeight(n: BNode | null): number {
  if (!n) return 1;
  if (n.color === 'red' && (n.left?.color === 'red' || n.right?.color === 'red')) return -1;
  const l = blackHeight(n.left);
  const r = blackHeight(n.right);
  if (l < 0 || r < 0 || l !== r) return -1;
  return l + (n.color === 'black' ? 1 : 0);
}

describe('RedBlackEngine', () => {
  let engine: RedBlackEngine;
  beforeEach(() => (engine = TestBed.inject(RedBlackEngine)));

  it('keeps every red-black property across many inserts', () => {
    let m = engine.seed([]);
    for (const k of [41, 38, 31, 12, 19, 8, 1, 2, 3, 4, 5, 60, 55, 70, 65]) {
      const r = engine.insert(m, k);
      expect(r.ok).toBe(true);
      m = r.model;
      expect(m.root!.color).toBe('black');
      expect(blackHeight(m.root)).toBeGreaterThan(0);
      expect(isBst(m.root)).toBe(true);
    }
  });

  it('keeps every red-black property while deleting in many different orders', () => {
    const keys = Array.from({ length: 24 }, (_, i) => i * 3 + 1);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      let m = engine.seed(shuffle(keys, seed));
      const left = new Set(keys);
      for (const k of shuffle(keys, seed * 7)) {
        const r = engine.delete(m, k);
        expect(r.ok).toBe(true);
        expectValidFrames(r.frames, RB_CODE.delete.length);
        for (const f of r.frames) {
          const c = /^Case (\d)/.exec(f.note);
          if (c) seen.add(c[1]);
        }
        m = r.model;
        left.delete(k);
        expect(inorderKeys(m.root)).toEqual([...left].sort((a, b) => a - b));
        expect(m.root?.color ?? 'black').toBe('black');
        expect(blackHeight(m.root)).toBeGreaterThan(0);
      }
      expect(m.root).toBeNull();
    }
    expect([...seen].sort()).toEqual(['1', '2', '3', '4']);
  });

  it('leaves the tree alone when the key to delete is absent', () => {
    const m = engine.seed();
    const r = engine.delete(m, 999);
    expect(r.ok).toBe(false);
    expect(inorderKeys(r.model.root)).toEqual(inorderKeys(m.root));
  });

  it('explains the fix-up cases', () => {
    const r = engine.insert(engine.seed([10, 20]), 30);
    expectValidFrames(r.frames, RB_CODE.insert.length);
    expect(r.frames.some((f) => f.note.includes('Case 3'))).toBe(true);
    const r2 = engine.insert(engine.seed([10, 5, 20]), 1);
    expect(r2.frames.some((f) => f.note.includes('Case 1'))).toBe(true);
    expect(engine.insert(r2.model, 1).ok).toBe(false);
  });

  it('searches', () => {
    const m = engine.seed();
    expect(engine.search(m, 25).ok).toBe(true);
    expect(engine.search(m, 26).ok).toBe(false);
  });
});
