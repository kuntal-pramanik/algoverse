import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';

export type SearchAlgorithmId =
  | 'linear'
  | 'binary'
  | 'jump'
  | 'interpolation'
  | 'exponential'
  | 'ternary'
  | 'fibonacci'
  | 'bounds';

export const SEARCH_ALGORITHMS: readonly SearchAlgorithmId[] = [
  'linear',
  'binary',
  'jump',
  'interpolation',
  'exponential',
  'ternary',
  'fibonacci',
  'bounds',
];

export const SEARCH_LABELS: Record<SearchAlgorithmId, string> = {
  linear: 'Linear',
  binary: 'Binary',
  jump: 'Jump',
  interpolation: 'Interpolation',
  exponential: 'Exponential',
  ternary: 'Ternary',
  fibonacci: 'Fibonacci',
  bounds: 'Lower / Upper bound',
};

/** Algorithms that work on data with duplicates (others need distinct values). */
export const ALLOWS_DUPLICATES: readonly SearchAlgorithmId[] = ['bounds'];

export type SearchPreset = 'random' | 'uniform' | 'skewed';

/** Snapshot drawn by the searching canvas. */
export interface SearchState {
  readonly cells: readonly CellDatum[];
  readonly pointers: readonly CellPointer[];
  /** Index of the target once known: number = found, null = not found, undefined = running. */
  readonly result?: number | null;
  readonly probes: number;
  /** Lower / upper bound results (bounds algorithm only). */
  readonly bounds?: { readonly lower: number; readonly upper: number };
}
