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
  | 'bucket'
  | 'three-way-quick'
  | 'dual-pivot'
  | 'introsort'
  | 'timsort';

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
  'three-way-quick',
  'dual-pivot',
  'introsort',
  'timsort',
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

/** One lane of a sorting race. */
export interface RaceLane {
  readonly id: SortAlgorithmId;
  readonly name: string;
  readonly sort: SortState;
  /** Narration of the lane's own current step. */
  readonly note: string;
  /** Steps taken so far (animation frames after the intro). */
  readonly step: number;
  /** Steps this algorithm needs in total. */
  readonly steps: number;
  readonly done: boolean;
}

/** Snapshot of a sorting race: both lanes at the same race step. */
export interface RaceState {
  readonly lanes: readonly [RaceLane, RaceLane];
  /** Race step (both lanes advance together). */
  readonly step: number;
  /** Lane id that finished first (set once someone has finished). */
  readonly winner?: SortAlgorithmId | 'tie';
}
