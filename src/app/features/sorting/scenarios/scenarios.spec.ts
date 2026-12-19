import { EXTERNAL_MERGE_SORT, externalSortCount } from './external-merge-sort';

describe('sorting scenarios', () => {
  it('external merge sort sorts and counts passes, reads and writes', () => {
    let seed = 3;
    const next = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
    for (let rep = 0; rep < 60; rep++) {
      const n = 2 + next(31);
      const values = Array.from({ length: n }, () => next(1000));
      const memory = 2 + next(7);
      const k = 2 + next(Math.min(memory, 6) - 1);
      const v = EXTERNAL_MERGE_SORT.run({
        values: values.join(' '),
        memory: String(memory),
        k: String(k),
      }).at(-1)!.vars!;
      expect(v['sorted']).toBe([...values].sort((a, b) => a - b).join(' '));
      const { mergePasses } = externalSortCount(n, memory, k);
      expect(v['passes']).toBe(1 + mergePasses);
      expect(v['reads']).toBe((1 + mergePasses) * n);
      expect(v['writes']).toBe((1 + mergePasses) * n);
    }
  });

  it('counts runs and merge passes', () => {
    expect(externalSortCount(20, 4, 3)).toEqual({ runs: 5, mergePasses: 2 });
    expect(externalSortCount(20, 4, 6)).toEqual({ runs: 5, mergePasses: 1 });
    expect(externalSortCount(6, 8, 2)).toEqual({ runs: 1, mergePasses: 0 });
    expect(() => EXTERNAL_MERGE_SORT.run({ values: '1 2 3', memory: '2', k: '3' })).toThrow(
      /at most M/,
    );
  });
});
