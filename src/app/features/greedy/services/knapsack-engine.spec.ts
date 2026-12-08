import { TestBed } from '@angular/core/testing';
import { KNAPSACK_PRESETS } from '../../../data/mocks/greedy';
import { KnapsackInput } from '../models/greedy';
import { parseKnapsack } from './greedy-parse';
import { KNAPSACK_CODE, KnapsackEngine } from './knapsack-engine';

/** Independent optimum: LP relaxation solved by trying every item as the split item is overkill –
 *  instead discretise to 0.01 kg and run unbounded-by-fraction DP. */
function lpOptimum(input: KnapsackInput): number {
  // fractional optimum = max over orderings is the ratio greedy; verify via exchange argument:
  // no unit of capacity can be moved from a lower-ratio item to a higher-ratio one.
  const units = Math.round(input.capacity * 100);
  const cells = input.items.flatMap((it) =>
    Array.from({ length: Math.round(it.weight * 100) }, () => it.value / (it.weight * 100)),
  );
  return cells
    .sort((a, b) => b - a)
    .slice(0, units)
    .reduce((s, v) => s + v, 0);
}

describe('KnapsackEngine', () => {
  let engine: KnapsackEngine;
  beforeEach(() => (engine = TestBed.inject(KnapsackEngine)));

  for (const preset of KNAPSACK_PRESETS) {
    it(`reaches the optimal fractional value: ${preset.label}`, () => {
      const r = parseKnapsack(preset.text, preset.number);
      if (!r.ok) throw new Error(r.error);
      const frames = engine.generate(r.value);
      const last = frames.at(-1)!.state;
      expect(last.total).toBeCloseTo(lpOptimum(r.value), 4);
      expect(last.total).toBeCloseTo(engine.solve(r.value), 6);
      const used = last.items.reduce((s, it) => s + it.taken * it.weight, 0);
      expect(used).toBeLessThanOrEqual(r.value.capacity + 1e-9);
      expect(last.zeroOne!).toBeLessThanOrEqual(last.total + 1e-9);
      frames.forEach((f) => expect(f.line!).toBeLessThan(KNAPSACK_CODE.length));
    });
  }

  it('classic example: 250 fractional, 0/1 best is lower', () => {
    const r = parseKnapsack(KNAPSACK_PRESETS[0].text, 50);
    if (!r.ok) throw new Error(r.error);
    expect(engine.solve(r.value)).toBeCloseTo(250);
    expect(engine.zeroOne(r.value)).toBe(235);
    const split = engine
      .generate(r.value)
      .at(-1)!
      .state.items.find((i) => i.taken > 0 && i.taken < 1);
    expect(split?.id).toBe('C');
    expect(split?.taken).toBeCloseTo(0.5);
  });
});
