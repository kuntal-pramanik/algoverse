import { Frame } from './frame';
import { buildQuestion, predictCheckpoints } from './predict';

const run = (lines: number[]): Frame<number>[] =>
  lines.map((line, i) => ({ state: i, note: `note ${i}`, line }));

describe('predict', () => {
  it('asks at branch points, spaced out, never on the intro or the summary', () => {
    const frames = run([-1, 0, 1, 1, 2, 0, 1, 2, 2, 0, 1, 3]);
    const at = predictCheckpoints(frames, 3);
    expect(at[0]).toBe(1);
    for (let k = 1; k < at.length; k++) expect(at[k] - at[k - 1]).toBeGreaterThanOrEqual(3);
    for (const i of at) {
      expect(i).toBeGreaterThan(0);
      expect(i).toBeLessThan(frames.length - 2);
      expect(frames[i + 1].line).not.toBe(frames[i].line);
    }
  });

  it('falls back to regular checkpoints when a run has no pseudocode lines', () => {
    const frames = Array.from({ length: 12 }, (_, i) => ({ state: i, note: `n${i}` }));
    expect(predictCheckpoints(frames, 4)).toEqual([1, 5, 9]);
  });

  it('builds three distinct options containing the real next step', () => {
    const frames = run([-1, 0, 1, 2, 0, 1, 2, 0, 1, 2, 3]);
    const q = buildQuestion(frames, 4);
    expect(q.at).toBe(4);
    expect(q.options).toHaveLength(3);
    expect(new Set(q.options).size).toBe(3);
    expect(q.options[q.answer]).toBe('note 5');
    expect(q.options).not.toContain('note 4'); // the current step is never offered
    expect(buildQuestion(frames, 4)).toEqual(q); // deterministic
  });

  it('copes with very short runs', () => {
    const frames = run([-1, 0, 1, 2]);
    const q = buildQuestion(frames, 1);
    expect(q.options[q.answer]).toBe('note 2');
    expect(q.options.length).toBeGreaterThanOrEqual(1);
  });
});
