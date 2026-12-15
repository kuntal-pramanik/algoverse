import { MERGE_INTERVALS } from './merge-intervals';
import { TRAPPING_RAIN } from './trapping-rain';

describe('technique scenarios', () => {
  it('merges overlapping, touching and nested intervals', () => {
    const run = (intervals: string) => MERGE_INTERVALS.run({ intervals }).at(-1)!.vars!['result'];
    expect(run('8-10, 1-3, 2-6, 15-18, 9-12')).toBe('1-6 8-12 15-18');
    expect(run('1-4, 4-5')).toBe('1-5');
    expect(run('1-20, 3-5')).toBe('1-20');
    expect(run('5-6')).toBe('5-6');
    expect(() => run('6-5')).toThrow(/ends before/);
    expect(() => run('abc')).toThrow(/not an interval/);
  });

  it('traps the same water as the left/right maximum definition', () => {
    for (const h of [
      [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1],
      [5, 0, 0, 0, 4],
      [1, 2, 3],
      [3, 1, 2, 5, 0, 4],
    ]) {
      const want = h.reduce(
        (s, x, i) => s + Math.min(Math.max(...h.slice(0, i + 1)), Math.max(...h.slice(i))) - x,
        0,
      );
      expect(TRAPPING_RAIN.run({ heights: h.join(',') }).at(-1)!.vars!['water']).toBe(want);
    }
  });
});
