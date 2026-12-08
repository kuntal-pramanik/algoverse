import { BarDatum } from '../../../ui/bar-chart/bar-chart';

export type SortAlgorithmId =
  | 'bubble'
  | 'selection'
  | 'insertion'
  | 'cocktail'
  | 'shell'
  | 'merge'
  | 'quick'
  | 'heap'
  | 'counting'
  | 'radix'
  | 'comb'
  | 'gnome'
  | 'odd-even'
  | 'cycle'
  | 'pancake'
  | 'bucket';

export const SORT_ALGORITHMS: readonly SortAlgorithmId[] = [
  'bubble',
  'selection',
  'insertion',
  'cocktail',
  'shell',
  'merge',
  'quick',
  'heap',
  'counting',
  'radix',
  'comb',
  'gnome',
  'odd-even',
  'cycle',
  'pancake',
  'bucket',
];

export type InputPreset = 'random' | 'nearly-sorted' | 'reversed' | 'few-unique';

/** Snapshot drawn by the sorting canvas. */
export interface SortState {
  readonly bars: readonly BarDatum[];
  /** Secondary row (merge buffer, counting buckets, radix buckets…). */
  readonly aux?: readonly BarDatum[];
  readonly auxLabel?: string;
  readonly comparisons: number;
  readonly writes: number;
}

export interface SortItem {
  readonly id: number;
  readonly value: number;
}
