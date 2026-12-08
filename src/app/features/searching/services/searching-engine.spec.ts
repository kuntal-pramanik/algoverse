import { TestBed } from '@angular/core/testing';
import { SEARCH_ALGORITHMS } from '../models/searching';
import { SearchingEngine } from './searching-engine';

describe('SearchingEngine', () => {
  let engine: SearchingEngine;
  const data = [3, 8, 12, 17, 21, 26, 30, 35, 41, 47, 52, 58, 63, 70, 77, 85];

  beforeEach(() => (engine = TestBed.inject(SearchingEngine)));

  for (const id of SEARCH_ALGORITHMS) {
    it(`${id}: finds every present value`, () => {
      data.forEach((v, idx) => {
        const last = engine.generate(id, data, v).at(-1)!;
        expect(last.state.result).toBe(idx);
        expect(last.state.cells[idx].state).toBe('found');
      });
    });

    it(`${id}: reports missing values and keeps frames valid`, () => {
      for (const missing of [1, 20, 99]) {
        const frames = engine.generate(id, data, missing);
        expect(frames.at(-1)!.state.result).toBeNull();
        const lines = engine.info(id).pseudocode.length;
        for (const f of frames) {
          expect(f.note.length).toBeGreaterThan(0);
          expect(f.line ?? 0).toBeLessThan(lines);
        }
      }
    });
  }

  it('binary search needs O(log n) probes', () => {
    const last = engine.generate('binary', data, 85).at(-1)!;
    expect(last.state.probes).toBeLessThanOrEqual(5);
  });

  it('bounds: counts duplicates and gives the insertion point for missing values', () => {
    const dup = [2, 4, 4, 4, 7, 9, 9, 12];
    const reference = (x: number) => ({
      lower: dup.findIndex((v) => v >= x) === -1 ? dup.length : dup.findIndex((v) => v >= x),
      upper: dup.findIndex((v) => v > x) === -1 ? dup.length : dup.findIndex((v) => v > x),
    });
    for (const x of [1, 2, 4, 5, 9, 12, 13]) {
      const last = engine.generate('bounds', dup, x).at(-1)!;
      expect(last.state.bounds).toEqual(reference(x));
      const { lower, upper } = reference(x);
      expect(last.state.result).toBe(upper > lower ? lower : null);
      expect(last.state.cells.filter((c) => c.state === 'found').length).toBe(upper - lower);
    }
  });

  it('fibonacci search uses a logarithmic number of probes', () => {
    for (const v of data) {
      expect(engine.generate('fibonacci', data, v).at(-1)!.state.probes).toBeLessThanOrEqual(7);
    }
  });

  it('creates inputs with duplicates on request', () => {
    const a = engine.createInput('random', 16, 3, true);
    expect(a).toEqual([...a].sort((x, y) => x - y));
    expect(new Set(a).size).toBeLessThan(a.length);
  });

  it('creates sorted deterministic inputs', () => {
    for (const p of ['random', 'uniform', 'skewed'] as const) {
      const a = engine.createInput(p, 12, 4);
      expect(a).toEqual([...a].sort((x, y) => x - y));
      expect(a).toEqual(engine.createInput(p, 12, 4));
    }
  });
});
