import { shuffle } from '../random/seeded-random';
import { Frame } from './frame';

/** A multiple-choice "what happens next?" question about one step of a run. */
export interface PredictQuestion {
  /** Frame the question is asked on (the answer is frame `at + 1`). */
  readonly at: number;
  readonly options: readonly string[];
  /** Index of the correct option. */
  readonly answer: number;
}

/** Minimum number of steps between two questions, so playback is not interrupted constantly. */
export const PREDICT_MIN_GAP = 4;

/**
 * Picks the frames worth asking about: moments where the algorithm takes a different branch
 * (the highlighted pseudocode line changes). The intro frame and the final summary are never
 * asked about; runs without pseudocode lines fall back to every few steps.
 */
export function predictCheckpoints(
  frames: readonly Frame<unknown>[],
  minGap = PREDICT_MIN_GAP,
): number[] {
  const out: number[] = [];
  const last = frames.length - 2; // the answer frame must exist and must not be the summary
  const hasLines = frames.some((f) => (f.line ?? -1) >= 0);
  for (let i = 1; i < last; i++) {
    if (out.length && i - out[out.length - 1] < minGap) continue;
    const here = frames[i];
    const next = frames[i + 1];
    if (!next.note || next.note === here.note) continue;
    const branch = hasLines ? (next.line ?? -1) >= 0 && next.line !== here.line : true;
    if (branch) out.push(i);
  }
  return out;
}

/**
 * Builds the question for frame `at`: the real next narration plus up to two other
 * narrations from nearby steps of the same run (preferring steps on a different
 * pseudocode line, so the choices describe genuinely different actions).
 * Deterministic for a given run and frame.
 */
export function buildQuestion(frames: readonly Frame<unknown>[], at: number): PredictQuestion {
  const correct = frames[at + 1].note;
  const nextLine = frames[at + 1].line;
  const seen = new Set<string>([correct, frames[at].note]);
  const near: { note: string; score: number }[] = [];
  const window = 24;
  for (let j = Math.max(1, at - window); j <= Math.min(frames.length - 2, at + window); j++) {
    const note = frames[j].note;
    if (j === at || j === at + 1 || !note || seen.has(note)) continue;
    seen.add(note);
    // prefer other branches, then steps close to the question
    near.push({ note, score: (frames[j].line === nextLine ? 100 : 0) + Math.abs(j - at) });
  }
  near.sort((a, b) => a.score - b.score);
  const distractors = near.slice(0, 2).map((d) => d.note);
  const options = shuffle([correct, ...distractors], at * 31 + frames.length);
  return { at, options, answer: options.indexOf(correct) };
}
