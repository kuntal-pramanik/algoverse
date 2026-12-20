import { TestBed } from '@angular/core/testing';
import { shuffle } from '../../../shared/random/seeded-random';
import { BTreeModel } from '../models/tree';
import { BTREE_CODE, BTreeEngine, btreeKeys, btreeNodes } from './b-tree-engine';

function checkInvariants(m: BTreeModel): void {
  const all = btreeNodes(m.root);
  const leafDepths = new Set(all.filter((x) => !x.node.children.length).map((x) => x.depth));
  expect(leafDepths.size).toBe(1);
  for (const { node } of all) {
    expect(node.keys.length).toBeLessThanOrEqual(m.order - 1);
    if (node !== m.root)
      expect(node.keys.length).toBeGreaterThanOrEqual(Math.ceil(m.order / 2) - 1);
    if (node.children.length) expect(node.children.length).toBe(node.keys.length + 1);
    expect([...node.keys]).toEqual([...node.keys].sort((a, b) => a - b));
  }
  const keys = btreeKeys(m.root);
  expect(keys).toEqual([...keys].sort((a, b) => a - b));
}

describe('BTreeEngine', () => {
  let engine: BTreeEngine;
  beforeEach(() => (engine = TestBed.inject(BTreeEngine)));

  for (const order of [3, 4, 5]) {
    it(`order ${order}: random inserts keep every B-tree invariant`, () => {
      const keys = shuffle(
        Array.from({ length: 30 }, (_, i) => i * 3 + 1),
        order,
      );
      let m = engine.empty(order);
      for (const k of keys) {
        const r = engine.insert(m, k);
        expect(r.ok).toBe(true);
        m = r.model;
        checkInvariants(m);
      }
      expect(btreeKeys(m.root).length).toBe(30);
    });
  }

  for (const order of [3, 4, 5]) {
    it(`order ${order}: deleting in any order keeps every B-tree invariant`, () => {
      const keys = Array.from({ length: 24 }, (_, i) => i * 2 + 1);
      const notes: string[] = [];
      for (let seed = 1; seed <= 15; seed++) {
        let m = engine.seed(order, shuffle(keys, seed));
        const left = new Set(keys);
        for (const k of shuffle(keys, seed * 11)) {
          const before = JSON.stringify(m);
          const r = engine.delete(m, k);
          expect(JSON.stringify(m)).toBe(before);
          expect(r.ok).toBe(true);
          for (const f of r.frames) expect(f.line ?? -1).toBeLessThan(BTREE_CODE.delete.length);
          notes.push(...r.frames.map((f) => f.note));
          m = r.model;
          left.delete(k);
          checkInvariants(m);
          expect(btreeKeys(m.root)).toEqual([...left].sort((a, b) => a - b));
        }
        expect(m.root.keys).toEqual([]);
      }
      for (const word of ['Borrow:', 'Merge:', 'Swap', 'one level shorter'])
        expect(notes.some((n) => n.includes(word))).toBe(true);
    });
  }

  it('reports a key that is not there', () => {
    const m = engine.seed(3, [10, 20, 30]);
    const r = engine.delete(m, 15);
    expect(r.ok).toBe(false);
    expect(r.model).toBe(m);
  });

  it('animates a split with an intro frame and valid lines', () => {
    const r = engine.insert(engine.seed(3, [10, 20]), 30);
    expect(r.frames[0].note).toContain('Goal');
    expect(r.frames.some((f) => f.note.includes('Overflow'))).toBe(true);
    expect(r.model.root.keys).toEqual([20]);
    for (const f of r.frames) expect(f.line ?? -1).toBeLessThan(BTREE_CODE.insert.length);
  });

  it('rejects duplicates and searches', () => {
    const m = engine.seed(4, [5, 1, 9, 7, 3, 8]);
    expect(engine.insert(m, 7).ok).toBe(false);
    expect(engine.search(m, 8).ok).toBe(true);
    expect(engine.search(m, 6).ok).toBe(false);
  });
});
