import { TestBed } from '@angular/core/testing';
import { ACTIVITY_PRESETS } from '../../../data/mocks/greedy';
import { Activity } from '../models/greedy';
import { ACTIVITY_CODE, ActivityEngine } from './activity-engine';
import { parseActivities } from './greedy-parse';

/** Brute force: largest pairwise-compatible subset. */
function bruteMax(acts: readonly Activity[]): number {
  let best = 0;
  for (let mask = 0; mask < 1 << acts.length; mask++) {
    const pick = acts.filter((_, i) => mask & (1 << i)).sort((a, b) => a.start - b.start);
    if (pick.every((a, i) => i === 0 || a.start >= pick[i - 1].end))
      best = Math.max(best, pick.length);
  }
  return best;
}

describe('ActivityEngine', () => {
  let engine: ActivityEngine;
  beforeEach(() => (engine = TestBed.inject(ActivityEngine)));

  for (const preset of ACTIVITY_PRESETS) {
    it(`selects the maximum number of activities: ${preset.label}`, () => {
      const r = parseActivities(preset.text);
      if (!r.ok) throw new Error(r.error);
      const frames = engine.generate(r.value);
      const last = frames.at(-1)!;
      expect(last.state.selected.length).toBe(bruteMax(r.value));
      expect(last.state.selected).toEqual(engine.solve(r.value));
      // chosen activities never overlap
      const chosen = r.value
        .filter((a) => last.state.selected.includes(a.id))
        .sort((a, b) => a.start - b.start);
      chosen.forEach((a, i) => i && expect(a.start).toBeGreaterThanOrEqual(chosen[i - 1].end));
      for (const f of frames) {
        expect(f.note.length).toBeGreaterThan(10);
        expect(f.line!).toBeLessThan(ACTIVITY_CODE.length);
      }
    });
  }

  it('sorts rows by finish time', () => {
    const acts = [
      { id: 'X', start: 0, end: 9 },
      { id: 'Y', start: 1, end: 2 },
    ];
    const sorted = engine.generate(acts)[1].state.activities;
    expect(sorted.find((a) => a.id === 'Y')!.row).toBe(0);
    expect(engine.initial(acts).activities[0].row).toBe(0);
  });
});
