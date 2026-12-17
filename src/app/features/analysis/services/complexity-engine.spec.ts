import { TestBed } from '@angular/core/testing';
import { LabAlgorithmId, SORT_LAB_IDS, SEARCH_LAB_IDS } from '../models/complexity-lab';
import { ComplexityEngine } from './complexity-engine';

describe('ComplexityEngine', () => {
  let engine: ComplexityEngine;

  beforeEach(() => {
    engine = TestBed.inject(ComplexityEngine);
  });

  it('builds doubling sizes', () => {
    expect(engine.sizesUpTo(256)).toEqual([16, 32, 64, 128, 256]);
  });

  it('generates inputs of the requested shape', () => {
    const sorted = engine.generate('sorted', 50, 1);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
    const reversed = engine.generate('reversed', 50, 1);
    expect(reversed).toEqual([...reversed].sort((a, b) => b - a));
    const nearly = engine.generate('nearly', 50, 1);
    const target = [...nearly].sort((a, b) => a - b);
    nearly.forEach((v, i) => expect(target.slice(Math.max(0, i - 1), i + 2)).toContain(v));
    expect(engine.generate('random', 30, 9)).toEqual(engine.generate('random', 30, 9));
  });

  it('counts exact comparisons for textbook cases', () => {
    const n = 64;
    const sorted = Array.from({ length: n }, (_, i) => i);
    const reversed = [...sorted].reverse();
    expect(engine.countSort('bubble', sorted).comparisons).toBe(n - 1);
    expect(engine.countSort('insertion', sorted).comparisons).toBe(n - 1);
    expect(engine.countSort('selection', sorted).comparisons).toBe((n * (n - 1)) / 2);
    expect(engine.countSort('bubble', reversed).comparisons).toBe((n * (n - 1)) / 2);
    expect(engine.countSort('quick', sorted).comparisons).toBe((n * (n - 1)) / 2);
    expect(engine.countSort('insertion', sorted).writes).toBe(0);
  });

  it('never changes the input it measures', () => {
    const input = engine.generate('random', 40, 5);
    const copy = [...input];
    for (const id of SORT_LAB_IDS) engine.countSort(id, input);
    expect(input).toEqual(copy);
  });

  it('counts search probes', () => {
    expect(engine.countSearch('linear', 100, 1000)).toBe(100);
    expect(engine.countSearch('binary', 1024, 4000)).toBe(11);
    expect(engine.countSearch('linear', 100, 0)).toBe(1);
    expect(engine.countSearch('jump', 100, 1000)).toBe(10);
    expect(engine.countSearch('jump', 100, 30)).toBeLessThanOrEqual(20);
  });

  it('fits growth classes', () => {
    const pts = (f: (n: number) => number) =>
      [16, 32, 64, 128, 256, 512].map((n) => ({ n, ops: f(n) }));
    expect(engine.fit(pts(() => 5))).toBe('1');
    expect(engine.fit(pts((n) => Math.log2(n) + 1))).toBe('log n');
    expect(engine.fit(pts((n) => 2 * Math.sqrt(n)))).toBe('√n');
    expect(engine.fit(pts((n) => n - 1))).toBe('n');
    expect(engine.fit(pts((n) => n * Math.log2(n) - n))).toBe('n log n');
    expect(engine.fit(pts((n) => (n * (n - 1)) / 2))).toBe('n²');
    expect(engine.fit(pts((n) => n).slice(0, 2))).toBeUndefined();
  });

  it.each<[LabAlgorithmId, 'random' | 'sorted' | 'reversed' | 'nearly' | 'miss' | 'hit', string]>([
    ['bubble', 'random', 'n²'],
    ['bubble', 'sorted', 'n'],
    ['insertion', 'nearly', 'n'],
    ['merge', 'random', 'n log n'],
    ['heap', 'random', 'n log n'],
    ['quick', 'random', 'n log n'],
    ['quick', 'reversed', 'n²'],
    ['linear', 'miss', 'n'],
    ['jump', 'miss', '√n'],
    ['binary', 'hit', 'log n'],
  ])('measures %s on %s input as O(%s)', (id, shape, expected) => {
    const frames = engine.run({
      family: SEARCH_LAB_IDS.includes(id as never) ? 'searching' : 'sorting',
      algorithms: [id],
      shape,
      sizes: engine.sizesUpTo(1024),
      metric: 'comparisons',
      seed: 42,
    });
    expect(frames.at(-1)!.state.series[0].fit).toBe(expected);
  });

  it('plays the experiment as intro, one frame per size and a summary', () => {
    const sizes = [16, 32, 64, 128];
    const frames = engine.run({
      family: 'sorting',
      algorithms: ['bubble', 'merge'],
      shape: 'random',
      sizes,
      metric: 'comparisons',
      seed: 1,
    });
    expect(frames.length).toBe(sizes.length + 2);
    expect(frames[0].state.series.every((s) => s.points.length === 0)).toBe(true);
    expect(frames[2].state.series[0].points.length).toBe(2);
    expect(frames[2].state.currentN).toBe(32);
    expect(frames.at(-1)!.note).toContain('Measured growth');
    for (const f of frames) {
      expect(f.note.length).toBeGreaterThan(10);
      expect(f.line ?? -1).toBeLessThan(engine.info.pseudocode.length);
    }
  });
});
