import { sortTone } from './sort-tone';

describe('sortTone', () => {
  const frame = (states: (string | undefined)[], values: number[]) => ({
    note: '',
    state: {
      bars: values.map((value, id) => ({ id, value, state: states[id] })),
      comparisons: 0,
      writes: 0,
    },
  });

  it('is silent when nothing is compared or swapped', () => {
    expect(sortTone(frame([undefined, 'sorted'], [5, 9]), 10)).toBeNull();
  });

  it('pitches small values low and large values high', () => {
    const low = sortTone(frame(['compare', 'compare'], [1, 1]), 100)!;
    const high = sortTone(frame(['swap', 'swap'], [100, 100]), 100)!;
    expect(low).toBeGreaterThanOrEqual(220);
    expect(high).toBe(880);
    expect(high).toBeGreaterThan(low);
  });
});
