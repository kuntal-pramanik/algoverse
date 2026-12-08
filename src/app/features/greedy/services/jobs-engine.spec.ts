import { TestBed } from '@angular/core/testing';
import { JOB_PRESETS } from '../../../data/mocks/greedy';
import { Job } from '../models/greedy';
import { parseJobs } from './greedy-parse';
import { JOBS_CODE, JobsEngine } from './jobs-engine';

/** Brute force: best profit over all feasible subsets. */
function bruteProfit(jobs: readonly Job[]): number {
  let best = 0;
  for (let mask = 0; mask < 1 << jobs.length; mask++) {
    const pick = jobs.filter((_, i) => mask & (1 << i)).sort((a, b) => a.deadline - b.deadline);
    if (pick.every((j, i) => j.deadline >= i + 1))
      best = Math.max(
        best,
        pick.reduce((s, j) => s + j.profit, 0),
      );
  }
  return best;
}

describe('JobsEngine', () => {
  let engine: JobsEngine;
  beforeEach(() => (engine = TestBed.inject(JobsEngine)));

  for (const preset of JOB_PRESETS) {
    it(`finds the maximum profit: ${preset.label}`, () => {
      const r = parseJobs(preset.text);
      if (!r.ok) throw new Error(r.error);
      const frames = engine.generate(r.value);
      const last = frames.at(-1)!.state;
      expect(last.profit).toBe(bruteProfit(r.value));
      // every scheduled job meets its deadline
      for (const j of last.jobs)
        if (j.slot !== null) expect(j.slot).toBeLessThanOrEqual(j.deadline);
      frames.forEach((f) => expect(f.line!).toBeLessThan(JOBS_CODE.length));
    });
  }

  it('classic preset earns 167', () => {
    const r = parseJobs(JOB_PRESETS[0].text);
    if (!r.ok) throw new Error(r.error);
    expect(engine.solve(r.value)).toBe(167);
    expect(engine.initial(r.value).slots.length).toBe(3);
  });
});
