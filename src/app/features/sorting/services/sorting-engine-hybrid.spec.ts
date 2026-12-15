import { TestBed } from '@angular/core/testing';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { HYBRID_INFO, HybridSortId } from './sorting-engine-hybrid';
import { SortingEngine } from './sorting-engine';

describe('hybrid sorts', () => {
  const ids = Object.keys(HYBRID_INFO) as HybridSortId[];
  const run = (id: HybridSortId, a: number[]) => TestBed.inject(SortingEngine).generate(id, a);

  it('sort random, sorted, reversed and duplicate-heavy inputs', () => {
    const rand = seededRandom(2);
    const inputs = Array.from({ length: 40 }, () =>
      Array.from({ length: randomInt(rand, 2, 32) }, () => randomInt(rand, 0, 12)),
    );
    const ramp = Array.from({ length: 32 }, (_, i) => i);
    inputs.push(ramp, [...ramp].reverse());
    for (const id of ids)
      for (const a of inputs)
        expect(
          run(id, a)
            .at(-1)!
            .state.bars.map((b) => b.value),
          `${id}: ${a}`,
        ).toEqual([...a].sort((x, y) => x - y));
  });

  it('timsort is stable and needs few comparisons on sorted input', () => {
    const bars = run('timsort', [3, 1, 3, 1, 2, 3, 1, 2, 2, 1]).at(-1)!.state.bars;
    for (let i = 1; i < bars.length; i++)
      if (bars[i].value === bars[i - 1].value) expect(bars[i].id).toBeGreaterThan(bars[i - 1].id);
    const ramp = Array.from({ length: 20 }, (_, i) => i);
    expect(run('timsort', ramp).at(-1)!.state.comparisons).toBe(19);
  });

  it('three-way partitioning finishes all copies of the pivot at once', () => {
    const frames = run('three-way-quick', [5, 5, 5, 5, 5, 5]);
    expect(frames.some((f) => f.note.includes('All 6 copies'))).toBe(true);
    expect(frames.at(-1)!.state.comparisons).toBe(5);
  });

  it('introsort falls back to heap sort when the pivots are bad', () => {
    // median-of-three killer: the chosen median is always the second largest value
    let a = [1, 2, 3, 4];
    while (a.length < 24) {
      const n = a.length + 2;
      const mid = (n - 1) >> 1;
      a = [...a.slice(0, mid), n - 1, ...a.slice(mid), n];
    }
    const frames = run('introsort', a);
    const values = frames.at(-1)!.state.bars.map((b) => b.value);
    expect(values).toEqual([...values].sort((x, y) => x - y));
    expect(frames.some((f) => f.note.includes('Switch to heap sort'))).toBe(true);
  });
});
