import { TestBed } from '@angular/core/testing';
import { SORT_ALGORITHMS } from '../models/sorting';
import { SortingEngine } from './sorting-engine';

describe('SortingEngine', () => {
  let engine: SortingEngine;
  const input = [42, 7, 19, 88, 3, 56, 7, 31, 64, 12, 99, 25];

  beforeEach(() => (engine = TestBed.inject(SortingEngine)));

  for (const id of SORT_ALGORITHMS) {
    it(`${id}: final frame is sorted and frames are valid`, () => {
      const frames = engine.generate(id, input);
      const last = frames.at(-1)!;
      const values = last.state.bars.map((b) => b.value);
      expect(values).toEqual([...input].sort((a, b) => a - b));
      expect(last.state.bars.every((b) => b.state === 'sorted')).toBe(true);
      const lines = engine.info(id).pseudocode.length;
      for (const f of frames) {
        expect(f.note.length).toBeGreaterThan(0);
        expect(f.line ?? -1).toBeLessThan(lines);
        // ids are a permutation – required for animated movement
        expect(new Set(f.state.bars.map((b) => b.id)).size).toBe(input.length);
      }
    });
  }

  it('sorts duplicate-heavy and tiny inputs with every algorithm', () => {
    for (const values of [
      [5, 5, 1, 5, 1, 9, 9, 0],
      [2, 1],
      [3, 3, 3],
    ]) {
      for (const id of SORT_ALGORITHMS) {
        const last = engine.generate(id, values).at(-1)!;
        expect(
          last.state.bars.map((b) => b.value),
          id,
        ).toEqual([...values].sort((a, b) => a - b));
      }
    }
  });

  it('cycle sort writes each misplaced element at most once', () => {
    const last = engine.generate('cycle', input).at(-1)!;
    expect(last.state.writes).toBeLessThanOrEqual(input.length);
  });

  it('handles already sorted input with early exit (bubble)', () => {
    const frames = engine.generate('bubble', [1, 2, 3, 4]);
    expect(frames.some((f) => f.note.includes('stop early'))).toBe(true);
  });

  it('creates deterministic presets', () => {
    expect(engine.createInput('random', 10, 5)).toEqual(engine.createInput('random', 10, 5));
    const rev = engine.createInput('reversed', 8);
    expect(rev).toEqual([...rev].sort((a, b) => b - a));
    expect(new Set(engine.createInput('few-unique', 20)).size).toBeLessThanOrEqual(4);
  });

  it('merge and quick sort record a complete recursion tree', () => {
    for (const id of ['merge', 'quick'] as const) {
      const frames = engine.generate(id, input);
      const last = frames.at(-1)!.calls!;
      expect(last.stack).toEqual([]);
      expect(last.nodes[0].label).toBe(`${id}Sort(0, ${input.length - 1})`);
      expect(last.nodes[0].result).toContain('sorted');
      // every call returned, and every non-root call has a parent recorded earlier
      for (const n of last.nodes.slice(1, last.size)) expect(n.parent).toBeLessThan(n.id);
      const deepest = Math.max(...frames.map((f) => f.calls!.stack.length));
      expect(deepest).toBeGreaterThan(2);
    }
    // merge sort on n items makes 2n − 1 calls
    expect(engine.generate('merge', input).at(-1)!.calls!.size).toBe(2 * input.length - 1);
    expect(engine.generate('bubble', input).at(-1)!.calls).toBeUndefined();
  });
});
