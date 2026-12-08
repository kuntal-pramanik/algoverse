import { TestBed } from '@angular/core/testing';
import { SEG_CODE, SegmentTreeEngine } from './segment-tree-engine';
import { expectValidFrames } from './tree-invariants.spec-helpers';

describe('SegmentTreeEngine', () => {
  let engine: SegmentTreeEngine;
  const values = [5, 8, 6, 3, 2, 7, 2, 6, 4];
  beforeEach(() => (engine = TestBed.inject(SegmentTreeEngine)));

  it('builds root = total sum', () => {
    const r = engine.build(values);
    expect(r.model.tree[1]).toBe(values.reduce((a, b) => a + b, 0));
    expectValidFrames(r.frames, SEG_CODE.build.length);
  });

  it('answers every range query correctly', () => {
    const m = engine.seed(values);
    for (let l = 0; l < values.length; l++) {
      for (let r = l; r < values.length; r++) {
        const res = engine.query(m, l, r);
        expect(res.ok).toBe(true);
        expect(res.frames.at(-1)!.note).toContain(
          `= ${values.slice(l, r + 1).reduce((a, b) => a + b, 0)}`,
        );
      }
    }
  });

  it('updates a point and later queries see it', () => {
    const m = engine.update(engine.seed(values), 3, 10).model;
    expect(m.values[3]).toBe(10);
    expect(m.tree[1]).toBe(values.reduce((a, b) => a + b, 0) + 7);
    expect(engine.query(m, 2, 4).ok).toBe(true);
  });
});
