import { TestBed } from '@angular/core/testing';
import { DP_DEFAULT_INPUT } from '../../../data/mocks/dp';
import { DP_ALGORITHMS, DpInput } from '../models/dp';
import { DpEngine } from './dp-engine';

describe('DpEngine', () => {
  let engine: DpEngine;
  const input: DpInput = DP_DEFAULT_INPUT;
  const cell = (frames: ReturnType<DpEngine['fibonacci']>, r: number, c: number) =>
    frames.at(-1)!.state.table[r][c].value;

  beforeEach(() => (engine = TestBed.inject(DpEngine)));

  it('fibonacci fills F(0..n)', () => {
    const f = engine.fibonacci(10);
    expect(cell(f, 0, 10)).toBe(55);
    expect(cell(f, 0, 7)).toBe(13);
  });

  it('lcs length and string', () => {
    const f = engine.lcs('ABCBDAB', 'BDCABA');
    expect(cell(f, 7, 6)).toBe(4);
    expect(f.at(-1)!.vars?.['lcs']).toHaveLength(4);
  });

  it('knapsack optimum', () => {
    const f = engine.knapsack([1, 3, 4, 5], [1, 4, 5, 7], 7);
    expect(cell(f, 4, 7)).toBe(9);
    expect(f.at(-1)!.state.answer).toContain('{2, 3}');
  });

  it('edit distance kitten → sitting = 3', () => {
    expect(cell(engine.editDistance('KITTEN', 'SITTING'), 6, 7)).toBe(3);
  });

  it('coin change minimum coins', () => {
    const f = engine.coinChange([1, 3, 4], 6);
    expect(cell(f, 0, 6)).toBe(2);
    expect(f.at(-1)!.state.answer).toContain('3 + 3');
    expect(engine.coinChange([5], 3).at(-1)!.state.answer).toContain('cannot');
  });

  it('lis length', () => {
    const f = engine.lis([10, 9, 2, 5, 3, 7, 101, 18]);
    expect(f.at(-1)!.vars?.['length']).toBe(4);
  });

  for (const id of DP_ALGORITHMS) {
    it(`${id}: frames have notes and valid lines`, () => {
      const frames = engine.generate(id, input);
      const lines = engine.info(id).pseudocode.length;
      expect(frames.length).toBeGreaterThan(2);
      for (const f of frames) {
        expect(f.note.length).toBeGreaterThan(0);
        expect(f.line ?? 0).toBeLessThan(lines);
      }
      expect(frames.at(-1)!.state.answer).toBeTruthy();
    });
  }
});
