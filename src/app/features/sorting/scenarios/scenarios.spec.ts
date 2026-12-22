import { EXTERNAL_MERGE_SORT, externalSortCount } from './external-merge-sort';
import { SORTING_CASES, arrange } from './sorting-cases';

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

  it('best vs worst input: every lane sorts the same values, insertion sort is O(n) vs O(n²)', () => {
    const values = '38 12 77 5 64 21 90 46 3 55';
    const sorted = values
      .split(' ')
      .map(Number)
      .sort((a, b) => a - b);
    expect(arrange('reversed', [3, 1, 2])).toEqual([3, 2, 1]);
    expect(arrange('typed', [3, 1, 2])).toEqual([3, 1, 2]);

    const last = SORTING_CASES.run({ algo: 'insertion', values }).at(-1)!;
    const lanes = last.state.lanes!;
    for (const l of lanes) {
      const bars = l.scene.panels[0];
      expect(bars.kind === 'bars' && bars.bars.map((b) => b.value)).toEqual(sorted);
    }
    expect(lanes.map((l) => l.title)).toEqual(['Already sorted', 'As typed', 'Reversed']);
    expect(lanes[0].best && lanes[2].worst).toBe(true);
    expect(last.vars!['Already sorted: operations']).toBeLessThan(20);
    expect(last.vars!['Reversed: operations']).toBeGreaterThan(80);

    // a naive quick sort is the other way round: a shuffled order is its best case
    const quick = SORTING_CASES.run({ algo: 'quick', values }).at(-1)!.state.lanes!;
    expect(quick[1].best).toBe(true);
    expect(quick[0].best || quick[2].best).toBe(false);
    expect(() => SORTING_CASES.run({ algo: 'merge', values: '5 x 7' })).toThrow(/whole number/);
  });
});
