import { CellDatum } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';

/** N-Queens snapshot. */
export interface QueensState {
  readonly board: readonly (readonly MatrixCell[])[];
  /** queens[row] = column, or −1. */
  readonly queens: readonly number[];
  readonly tries: number;
  readonly backtracks: number;
}

export type Peg = 0 | 1 | 2;
export const PEG_NAMES = ['A', 'B', 'C'] as const;

/** Tower of Hanoi snapshot. */
export interface HanoiState {
  /** Disk sizes per peg, bottom → top. */
  readonly pegs: readonly (readonly number[])[];
  readonly moving?: { readonly disk: number; readonly from: Peg; readonly to: Peg };
  /** Recursion call stack, outermost first. */
  readonly stack: readonly string[];
  readonly moves: number;
}

/** Sudoku snapshot. */
export interface SudokuState {
  readonly grid: readonly (readonly MatrixCell[])[];
  readonly tries: number;
  readonly backtracks: number;
  readonly solved: boolean;
}

export type EnumerationMode = 'subsets' | 'permutations';

/** Subsets / permutations recursion-tree snapshot. */
export interface EnumerationState {
  readonly nodes: readonly GraphNodeDatum[];
  readonly edges: readonly GraphEdgeDatum[];
  readonly current: readonly CellDatum[];
  readonly results: readonly string[];
}

export type SudokuPresetId = 'easy' | 'medium';

/** Snapshot for grid searches: rat in a maze, knight's tour, word search. */
export interface GridSearchState {
  readonly grid: readonly (readonly MatrixCell[])[];
  readonly tries: number;
  readonly backtracks: number;
  readonly solved: boolean;
  /** Length of the current partial path (moves placed / letters matched). */
  readonly depth: number;
}

/** Graph colouring snapshot. */
export interface ColoringState {
  readonly nodes: readonly GraphNodeDatum[];
  readonly edges: readonly GraphEdgeDatum[];
  readonly tries: number;
  readonly backtracks: number;
  readonly solved: boolean;
}

/** Small undirected graph used by graph colouring. */
export interface PuzzleGraph {
  readonly nodes: readonly { readonly id: string; readonly x: number; readonly y: number }[];
  readonly edges: readonly (readonly [string, string])[];
}

export type KnightStrategy = 'warnsdorff' | 'plain';
