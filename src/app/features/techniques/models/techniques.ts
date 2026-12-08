import { BarDatum } from '../../../ui/bar-chart/bar-chart';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';

export type TechniqueId =
  'two-pointers' | 'sliding-window' | 'prefix-sum' | 'kadane' | 'dutch-flag' | 'monotonic-stack';

export type TechniqueMode =
  | 'pair-sum'
  | 'water'
  | 'fixed'
  | 'longest-unique'
  | 'range-sum'
  | 'max-subarray'
  | 'three-way'
  | 'next-greater'
  | 'histogram';

/** What the input form asks for. */
export type InputKind = 'numbers' | 'text';

export interface ModeConfig {
  readonly id: TechniqueMode;
  readonly label: string;
  readonly input: InputKind;
  readonly inputLabel: string;
  readonly defaultInput: string;
  readonly placeholder: string;
  /** Optional numeric parameter (target sum, window size k). */
  readonly param?: {
    readonly label: string;
    readonly default: number;
    readonly min: number;
    readonly max: number;
  };
  /** Optional free-text parameter (range queries). */
  readonly extra?: {
    readonly label: string;
    readonly default: string;
    readonly placeholder: string;
  };
  /** Sort numeric input ascending before running (algorithms that need sorted data). */
  readonly sorted?: boolean;
  /** Allowed numeric value range. */
  readonly range: readonly [number, number];
  readonly maxLength: number;
}

export interface TechniqueConfig {
  readonly id: TechniqueId;
  readonly modes: readonly ModeConfig[];
}

/** One labelled row of cells under (or instead of) the bar chart. */
export interface TechRow {
  readonly label: string;
  readonly cells: readonly CellDatum[];
  readonly pointers?: readonly CellPointer[];
}

export interface TechChip {
  readonly label: string;
  readonly value: string;
}

/** Snapshot drawn by the techniques canvas. */
export interface TechState {
  readonly rows: readonly TechRow[];
  readonly bars?: readonly BarDatum[];
  readonly chips: readonly TechChip[];
}

/** Parsed input handed to the engine. */
export interface TechInput {
  readonly numbers: readonly number[];
  readonly text: string;
  readonly param: number;
  /** Parsed range queries [l, r] (prefix sums). */
  readonly queries: readonly (readonly [number, number])[];
}

export const TECHNIQUES: Record<TechniqueId, TechniqueConfig> = {
  'two-pointers': {
    id: 'two-pointers',
    modes: [
      {
        id: 'pair-sum',
        label: 'Pair with target sum',
        input: 'numbers',
        inputLabel: 'Sorted numbers',
        defaultInput: '1, 3, 4, 6, 8, 11, 13, 15, 19',
        placeholder: '1, 3, 4, 6, 8, 11',
        param: { label: 'Target sum', default: 19, min: -999, max: 999 },
        sorted: true,
        range: [-99, 99],
        maxLength: 16,
      },
      {
        id: 'water',
        label: 'Container with most water',
        input: 'numbers',
        inputLabel: 'Wall heights',
        defaultInput: '1, 8, 6, 2, 5, 4, 8, 3, 7',
        placeholder: '1, 8, 6, 2, 5, 4, 8, 3, 7',
        range: [0, 99],
        maxLength: 16,
      },
    ],
  },
  'sliding-window': {
    id: 'sliding-window',
    modes: [
      {
        id: 'fixed',
        label: 'Max sum of k elements',
        input: 'numbers',
        inputLabel: 'Numbers',
        defaultInput: '2, 1, 5, 1, 3, 2, 9, 4, 1, 6',
        placeholder: '2, 1, 5, 1, 3, 2',
        param: { label: 'Window size k', default: 3, min: 1, max: 16 },
        range: [-99, 99],
        maxLength: 16,
      },
      {
        id: 'longest-unique',
        label: 'Longest substring without repeats',
        input: 'text',
        inputLabel: 'Text',
        defaultInput: 'abcabcbbxyz',
        placeholder: 'pwwkew',
        range: [0, 0],
        maxLength: 18,
      },
    ],
  },
  'prefix-sum': {
    id: 'prefix-sum',
    modes: [
      {
        id: 'range-sum',
        label: 'Range-sum queries',
        input: 'numbers',
        inputLabel: 'Numbers',
        defaultInput: '3, 1, 4, 1, 5, 9, 2, 6',
        placeholder: '3, 1, 4, 1, 5, 9',
        extra: {
          label: 'Queries (l-r, 0-based)',
          default: '1-3, 0-7, 4-5',
          placeholder: '1-3, 2-5',
        },
        range: [-99, 99],
        maxLength: 14,
      },
    ],
  },
  kadane: {
    id: 'kadane',
    modes: [
      {
        id: 'max-subarray',
        label: 'Maximum subarray',
        input: 'numbers',
        inputLabel: 'Numbers (negatives allowed)',
        defaultInput: '-2, 1, -3, 4, -1, 2, 1, -5, 4',
        placeholder: '-2, 1, -3, 4, -1, 2',
        range: [-99, 99],
        maxLength: 16,
      },
    ],
  },
  'dutch-flag': {
    id: 'dutch-flag',
    modes: [
      {
        id: 'three-way',
        label: 'Sort 0s, 1s and 2s',
        input: 'numbers',
        inputLabel: 'Values (only 0, 1, 2)',
        defaultInput: '2, 0, 2, 1, 1, 0, 1, 2, 0, 1',
        placeholder: '2, 0, 1, 2, 0',
        range: [0, 2],
        maxLength: 16,
      },
    ],
  },
  'monotonic-stack': {
    id: 'monotonic-stack',
    modes: [
      {
        id: 'next-greater',
        label: 'Next greater element',
        input: 'numbers',
        inputLabel: 'Numbers',
        defaultInput: '4, 5, 2, 10, 8, 3, 6, 1',
        placeholder: '4, 5, 2, 10, 8',
        range: [-99, 99],
        maxLength: 14,
      },
      {
        id: 'histogram',
        label: 'Largest rectangle in histogram',
        input: 'numbers',
        inputLabel: 'Bar heights',
        defaultInput: '2, 1, 5, 6, 2, 3, 4, 1',
        placeholder: '2, 1, 5, 6, 2, 3',
        range: [0, 99],
        maxLength: 14,
      },
    ],
  },
};
