import { Frame } from '../../../shared/player/frame';
import { SortState } from '../models/sorting';

/** Lowest / highest tone (Hz) for the smallest / largest value. */
const LOW = 220;
const HIGH = 880;

/**
 * Sound mode for sorting: a frame that compares or swaps bars sounds a tone whose pitch follows
 * the values involved (small values low, large values high); other frames stay silent.
 */
export function sortTone(frame: Frame<unknown>, max: number): number | null {
  const state = frame.state as SortState | undefined;
  const hot = state?.bars?.filter((b) => b.state === 'compare' || b.state === 'swap') ?? [];
  if (!hot.length) return null;
  const avg = hot.reduce((s, b) => s + b.value, 0) / hot.length;
  return Math.round(LOW + (Math.min(avg, max) / Math.max(1, max)) * (HIGH - LOW));
}
