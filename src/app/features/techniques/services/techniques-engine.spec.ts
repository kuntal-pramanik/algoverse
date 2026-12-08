import { TestBed } from '@angular/core/testing';
import { Frame } from '../../../shared/player/frame';
import { TechInput, TechState, TechniqueMode } from '../models/techniques';
import { TechniquesEngine } from './techniques-engine';

const input = (p: Partial<TechInput>): TechInput => ({
  numbers: [],
  text: '',
  param: 0,
  queries: [],
  ...p,
});
const chip = (f: Frame<TechState>, label: string) =>
  f.state.chips.find((c) => c.label === label)?.value;

describe('TechniquesEngine', () => {
  let engine: TechniquesEngine;
  beforeEach(() => (engine = TestBed.inject(TechniquesEngine)));

  const valid = (mode: TechniqueMode, frames: Frame<TechState>[]) => {
    const lines = engine.info(mode).pseudocode.length;
    expect(frames.length).toBeGreaterThan(2);
    for (const f of frames) {
      expect(f.note.length).toBeGreaterThan(10);
      expect(f.line ?? -1).toBeLessThan(lines);
    }
  };

  it('pair sum finds a pair or reports none', () => {
    const a = [1, 3, 4, 6, 8, 11, 13, 15, 19];
    const hit = engine.generate('pair-sum', input({ numbers: a, param: 19 }));
    valid('pair-sum', hit);
    const found = hit
      .at(-1)!
      .state.rows[0].cells.filter((c) => c.state === 'found')
      .map((c) => Number(c.value));
    expect(found.reduce((x, y) => x + y, 0)).toBe(19);
    const miss = engine.generate('pair-sum', input({ numbers: [1, 2, 4], param: 100 }));
    expect(chip(miss.at(-1)!, 'result')).toBe('no pair');
  });

  it('container with most water matches brute force', () => {
    const h = [1, 8, 6, 2, 5, 4, 8, 3, 7];
    let brute = 0;
    for (let i = 0; i < h.length; i++)
      for (let j = i + 1; j < h.length; j++)
        brute = Math.max(brute, Math.min(h[i], h[j]) * (j - i));
    const frames = engine.generate('water', input({ numbers: h }));
    valid('water', frames);
    expect(chip(frames.at(-1)!, 'best area')).toBe(String(brute));
  });

  it('fixed window gives the max sum of k', () => {
    const a = [2, 1, 5, 1, 3, 2, 9, 4, 1, 6];
    const frames = engine.generate('fixed', input({ numbers: a, param: 3 }));
    valid('fixed', frames);
    expect(chip(frames.at(-1)!, 'best')).toBe('15');
  });

  it('longest substring without repeats', () => {
    for (const [s, len] of [
      ['abcabcbb', 3],
      ['bbbbb', 1],
      ['pwwkew', 3],
      ['abcabcbbxyz', 4],
    ] as const) {
      const frames = engine.generate('longest-unique', input({ text: s }));
      valid('longest-unique', frames);
      expect(chip(frames.at(-1)!, 'best')).toBe(String(len));
    }
  });

  it('prefix sums answer range queries', () => {
    const a = [3, 1, 4, 1, 5, 9, 2, 6];
    const frames = engine.generate(
      'range-sum',
      input({
        numbers: a,
        queries: [
          [1, 3],
          [0, 7],
          [4, 5],
        ],
      }),
    );
    valid('range-sum', frames);
    expect(chip(frames.at(-1)!, 'answers')).toBe('[1..3] = 6 · [0..7] = 31 · [4..5] = 14');
    const p = frames.at(-1)!.state.rows[1].cells.map((c) => c.value);
    expect(p).toEqual([0, 3, 4, 8, 9, 14, 23, 25, 31]);
  });

  it('kadane finds the maximum subarray (incl. all-negative input)', () => {
    const brute = (a: number[]) => {
      let best = -Infinity;
      for (let i = 0; i < a.length; i++)
        for (let j = i; j < a.length; j++)
          best = Math.max(
            best,
            a.slice(i, j + 1).reduce((x, y) => x + y, 0),
          );
      return best;
    };
    for (const a of [
      [-2, 1, -3, 4, -1, 2, 1, -5, 4],
      [-3, -1, -2],
      [5, -9, 6],
    ]) {
      const frames = engine.generate('max-subarray', input({ numbers: a }));
      valid('max-subarray', frames);
      expect(chip(frames.at(-1)!, 'best')).toBe(String(brute(a)));
    }
  });

  it('dutch flag groups 0s, 1s, 2s and keeps element identity', () => {
    const a = [2, 0, 2, 1, 1, 0, 1, 2, 0, 1];
    const frames = engine.generate('three-way', input({ numbers: a }));
    valid('three-way', frames);
    const cells = frames.at(-1)!.state.rows[0].cells;
    expect(cells.map((c) => c.value)).toEqual([...a].sort());
    expect(new Set(cells.map((c) => c.id)).size).toBe(a.length);
  });

  it('next greater element matches brute force', () => {
    const a = [4, 5, 2, 10, 8, 3, 6, 1];
    const expected = a.map((x, i) => a.slice(i + 1).find((y) => y > x) ?? -1);
    const frames = engine.generate('next-greater', input({ numbers: a }));
    valid('next-greater', frames);
    expect(frames.at(-1)!.state.rows[1].cells.map((c) => c.value)).toEqual(expected);
  });

  it('largest rectangle in histogram matches brute force', () => {
    for (const h of [
      [2, 1, 5, 6, 2, 3, 4, 1],
      [2, 4],
      [0, 0],
      [3, 3, 3],
    ]) {
      let brute = 0;
      for (let i = 0; i < h.length; i++)
        for (let j = i; j < h.length; j++)
          brute = Math.max(brute, Math.min(...h.slice(i, j + 1)) * (j - i + 1));
      const frames = engine.generate('histogram', input({ numbers: h }));
      valid('histogram', frames);
      expect(chip(frames.at(-1)!, 'best area')).toBe(String(brute));
    }
  });
});
