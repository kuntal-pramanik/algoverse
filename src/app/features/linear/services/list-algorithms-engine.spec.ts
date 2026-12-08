import { TestBed } from '@angular/core/testing';
import { CYCLE_CODE, ListAlgorithmsEngine, MERGE_CODE } from './list-algorithms-engine';

describe('ListAlgorithmsEngine', () => {
  let engine: ListAlgorithmsEngine;
  beforeEach(() => (engine = TestBed.inject(ListAlgorithmsEngine)));

  it('finds the loop start for every possible entry index', () => {
    const values = [3, 8, 1, 9, 4, 7, 2, 6];
    for (let loopAt = 0; loopAt < values.length; loopAt++) {
      const r = engine.detectCycle({ values, loopAt });
      expect(r.start, `loop at ${loopAt}`).toBe(loopAt);
      expect(r.meet).not.toBeNull();
      expect(r.frames.at(-1)!.note).toContain(`index ${loopAt}`);
    }
  });

  it('reports no cycle for acyclic lists of any length', () => {
    for (const values of [
      [1, 2],
      [1, 2, 3],
      [5, 6, 7, 8, 9],
    ]) {
      const r = engine.detectCycle({ values, loopAt: -1 });
      expect(r.start).toBeNull();
      expect(r.frames.at(-1)!.note).toContain('no cycle');
    }
  });

  it('merges into a sorted list containing every node', () => {
    const cases: [number[], number[]][] = [
      [
        [1, 4, 7, 9],
        [2, 3, 8, 10, 12],
      ],
      [[], [1, 2]],
      [[5, 5, 6], [5]],
      [
        [10, 20],
        [1, 2, 3],
      ],
    ];
    for (const [a, b] of cases) {
      const r = engine.merge({ a, b });
      expect(r.merged).toEqual([...a, ...b].sort((x, y) => x - y));
    }
  });

  it('frames are valid', () => {
    const c = engine.detectCycle({ values: [1, 2, 3, 4], loopAt: 1 });
    const m = engine.merge({ a: [1, 3], b: [2] });
    for (const f of c.frames) expect(f.line ?? -1).toBeLessThan(CYCLE_CODE.length);
    for (const f of m.frames) expect(f.line ?? -1).toBeLessThan(MERGE_CODE.length);
    expect(c.frames[0].note).toContain('Goal');
    expect(m.frames[0].note).toContain('Goal');
    for (const f of [...c.frames, ...m.frames])
      expect(new Set(f.state.nodes.map((n) => n.id)).size).toBe(f.state.nodes.length);
  });
});
