import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';

/** Route segment of each string algorithm (`strings/<id>`). */
export type StringAlgorithmId =
  'naive' | 'kmp' | 'rabin-karp' | 'boyer-moore' | 'z-algorithm' | 'manacher';

export const STRING_ALGORITHMS: readonly StringAlgorithmId[] = [
  'naive',
  'kmp',
  'rabin-karp',
  'boyer-moore',
  'z-algorithm',
  'manacher',
];

export const STRING_LABELS: Record<StringAlgorithmId, string> = {
  naive: 'Naive',
  kmp: 'KMP',
  'rabin-karp': 'Rabin-Karp',
  'boyer-moore': 'Boyer-Moore',
  'z-algorithm': 'Z-Algorithm',
  manacher: 'Manacher',
};

/** Algorithms that search a pattern (Manacher only needs the text). */
export const NEEDS_PATTERN = (id: StringAlgorithmId): boolean => id !== 'manacher';

export interface AuxRow {
  readonly label: string;
  readonly cells: readonly CellDatum[];
  readonly pointers?: readonly CellPointer[];
}

export interface Chip {
  readonly label: string;
  readonly value: string;
  readonly tone?: 'good' | 'bad' | 'info';
}

/** Snapshot drawn by the strings canvas. */
export interface StringState {
  /**
   * `align`: text row with the pattern sliding underneath at `shift`.
   * `single`: one row (`text`) – pattern alone (KMP table), P$T (Z) or #-text (Manacher).
   */
  readonly mode: 'align' | 'single';
  readonly text: readonly CellDatum[];
  readonly textLabel: string;
  readonly pattern: readonly CellDatum[];
  readonly shift: number;
  readonly pointers: readonly CellPointer[];
  readonly aux?: AuxRow;
  readonly matches: readonly number[];
  readonly comparisons: number;
  readonly chips: readonly Chip[];
}
