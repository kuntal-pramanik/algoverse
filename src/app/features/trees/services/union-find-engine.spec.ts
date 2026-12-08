import { TestBed } from '@angular/core/testing';
import { UF_CODE, UnionFindEngine } from './union-find-engine';
import { expectValidFrames } from './tree-invariants.spec-helpers';

describe('UnionFindEngine', () => {
  let engine: UnionFindEngine;
  beforeEach(() => (engine = TestBed.inject(UnionFindEngine)));

  it('seeds the example sets', () => {
    const m = engine.seed();
    const root = (x: number) => engine.rootOf(m, x);
    expect(root(0)).toBe(root(3));
    expect(root(7)).toBe(root(9));
    expect(root(4)).toBe(4);
    expect(root(0)).not.toBe(root(5));
  });

  it('unions by rank and reports already-connected sets', () => {
    const m = engine.seed(4, []);
    const r = engine.union(m, 0, 1);
    expect(r.ok).toBe(true);
    expect(r.model.rank[0]).toBe(1);
    expect(r.model.parent[1]).toBe(0);
    expectValidFrames(r.frames, UF_CODE.union.length);
    const r2 = engine.union(r.model, 2, 0);
    expect(r2.model.parent[2]).toBe(0); // lower rank goes under higher rank
    expect(engine.union(r2.model, 1, 2).ok).toBe(false);
  });

  it('compresses paths on find', () => {
    // chain 3 → 2 → 1 → 0 built by hand
    const m = { parent: [0, 0, 1, 2], rank: [3, 2, 1, 0] };
    const r = engine.find(m, 3);
    expect(r.model.parent).toEqual([0, 0, 0, 0]);
    expect(r.frames.some((f) => f.note.includes('Path compression'))).toBe(true);
  });
});
