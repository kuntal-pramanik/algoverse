import { TestBed } from '@angular/core/testing';
import { FENWICK_CODE, FenwickEngine, lowbit, naivePrefix } from './fenwick-engine';
import { expectValidFrames } from './tree-invariants.spec-helpers';

describe('FenwickEngine', () => {
  let engine: FenwickEngine;
  const values = [3, 2, -1, 6, 5, 4, -3, 3, 7, 2, 3, 9, -4];
  beforeEach(() => (engine = TestBed.inject(FenwickEngine)));

  it('lowbit isolates the lowest set bit', () => {
    expect([1, 2, 6, 8, 12].map(lowbit)).toEqual([1, 2, 2, 8, 4]);
  });

  it('build produces the same bit[] as seeding', () => {
    const r = engine.build(values);
    expect(r.model.bit).toEqual(engine.seed(values).bit);
    expectValidFrames(r.frames, FENWICK_CODE.build.length);
  });

  it('prefix sums match a naive sum for every index', () => {
    const m = engine.seed(values);
    for (let i = 1; i <= values.length; i++) {
      const r = engine.prefix(m, i);
      expect(r.ok).toBe(true);
      expect(r.frames.at(-1)!.note).toContain(`prefix(${i}) = ${naivePrefix(m.values, i)}`);
    }
  });

  it('range sums match for every range', () => {
    const m = engine.seed(values);
    for (let l = 1; l <= values.length; l++) {
      for (let r = l; r <= values.length; r++) expect(engine.range(m, l, r).ok).toBe(true);
    }
  });

  it('updates keep prefix sums correct', () => {
    let m = engine.seed(values);
    m = engine.update(m, 5, 20).model;
    m = engine.update(m, 1, -7).model;
    expect(m.values[5]).toBe(20);
    for (let i = 1; i <= values.length; i++) expect(engine.prefix(m, i).ok).toBe(true);
    expect(m.bit).toEqual(engine.seed(m.values.slice(1)).bit);
  });
});
