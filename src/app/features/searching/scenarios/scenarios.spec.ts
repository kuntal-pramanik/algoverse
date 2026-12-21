import { BINARY_SEARCH_ANSWER, loadDays } from './binary-search-answer';
import { QUICKSELECT } from './quickselect';

describe('searching scenarios', () => {
  it('quickselect finds the k-th smallest value for every k', () => {
    const a = [7, 2, 9, 4, 11, 5, 5, 3];
    const sorted = [...a].sort((x, y) => x - y);
    for (let k = 1; k <= a.length; k++) {
      const last = QUICKSELECT.run({ values: a.join(','), k: String(k) }).at(-1)!;
      expect(last.vars!['answer']).toBe(sorted[k - 1]);
    }
    expect(() => QUICKSELECT.run({ values: '1, 2', k: '3' })).toThrow(/at most 2/);
  });

  it('binary search on the answer matches trying every capacity', () => {
    const w = [3, 2, 2, 4, 1, 4, 9, 2];
    for (let days = 1; days <= w.length; days++) {
      let cap = Math.max(...w);
      while (loadDays(w, cap).at(-1)! > days) cap++;
      const last = BINARY_SEARCH_ANSWER.run({ weights: w.join(' '), days: String(days) }).at(-1)!;
      expect(last.vars!['answer']).toBe(cap);
    }
    expect(() => BINARY_SEARCH_ANSWER.run({ weights: '1 2', days: '3' })).toThrow();
  });
});
