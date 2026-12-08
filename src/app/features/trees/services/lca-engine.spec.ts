import { TestBed } from '@angular/core/testing';
import { inorderKeys } from './binary-tree';
import { LCA_CODE, LcaEngine, bruteLca } from './lca-engine';
import { expectValidFrames } from './tree-invariants.spec-helpers';

describe('LcaEngine', () => {
  let engine: LcaEngine;
  beforeEach(() => (engine = TestBed.inject(LcaEngine)));

  it('both methods agree with brute force on every pair', () => {
    const m = engine.build();
    const keys = inorderKeys(m.root);
    for (const a of keys) {
      for (const b of keys) {
        expect(engine.lca(m, a, b, 'recursive').ok, `rec ${a},${b}`).toBe(true);
        expect(engine.lca(m, a, b, 'lifting').ok, `lift ${a},${b}`).toBe(true);
      }
    }
  });

  it('reports the answer and produces valid frames', () => {
    const m = engine.build();
    const r = engine.lca(m, 33, 55, 'recursive');
    expect(bruteLca(m.root, 33, 55)).toBe(40);
    expect(r.frames.at(-1)!.note).toContain('= 40');
    expectValidFrames(r.frames, LCA_CODE.recursive.length);
    expectValidFrames(engine.lca(m, 5, 35, 'lifting').frames, LCA_CODE.lifting.length);
  });
});
