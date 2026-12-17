import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';

export type CoreDpAlgorithmId =
  'fibonacci' | 'lcs' | 'knapsack' | 'edit-distance' | 'coin-change' | 'lis';
export type ExtraDpAlgorithmId =
  'matrix-chain' | 'rod-cutting' | 'subset-sum' | 'min-path-sum' | 'lps' | 'word-break';
/** Algorithms that can also run top-down (recursion + memo). */
export type MemoDpAlgorithmId = 'fibonacci' | 'lcs';
/** Bottom-up table filling, or top-down recursion with a memo. */
export type DpApproach = 'table' | 'memo';
export type DpAlgorithmId = CoreDpAlgorithmId | ExtraDpAlgorithmId;

export const EXTRA_DP_ALGORITHMS: readonly ExtraDpAlgorithmId[] = [
  'matrix-chain',
  'rod-cutting',
  'subset-sum',
  'min-path-sum',
  'lps',
  'word-break',
];

export const DP_ALGORITHMS: readonly DpAlgorithmId[] = [
  'fibonacci',
  'lcs',
  'knapsack',
  'edit-distance',
  'coin-change',
  'lis',
  ...EXTRA_DP_ALGORITHMS,
];

/** Every editable input of the DP page (each algorithm reads its own fields). */
export interface DpInput {
  readonly n: number;
  readonly a: string;
  readonly b: string;
  readonly weights: readonly number[];
  readonly values: readonly number[];
  readonly capacity: number;
  readonly coins: readonly number[];
  readonly amount: number;
  readonly seq: readonly number[];
  /** Matrix chain: dimensions p0..pn (matrix i is p[i−1] × p[i]). */
  readonly dims: readonly number[];
  /** Rod cutting: price of a piece of length 1, 2, … (rod length = prices.length). */
  readonly prices: readonly number[];
  /** Subset sum: the numbers to choose from. */
  readonly set: readonly number[];
  readonly target: number;
  /** Subset sum: when true the target is half the total (equal partition). */
  readonly partition: boolean;
  /** Min path sum: cost grid. */
  readonly grid: readonly (readonly number[])[];
  /** Word break: text to split and the dictionary. */
  readonly text: string;
  readonly dict: readonly string[];
}

/** Snapshot drawn by the DP canvas. */
export interface DpState {
  readonly table: readonly (readonly MatrixCell[])[];
  readonly rowHeaders?: readonly string[];
  readonly colHeaders?: readonly string[];
  /** Reconstructed answer shown under the table once known. */
  readonly answer?: string;
}
