import { VisualState } from '../../../shared/visual/visual-state';

export type HashMode = 'chaining' | 'linear' | 'quadratic' | 'double';
export type HashOp = 'insert' | 'search' | 'delete';

export const HASH_MODES: readonly HashMode[] = ['chaining', 'linear', 'quadratic', 'double'];

/** Marker left behind by a delete in open addressing. */
export const TOMBSTONE = 'DEL' as const;
export type OpenSlot = number | null | typeof TOMBSTONE;

/** The real table (structure model). */
export interface HashModel {
  readonly mode: HashMode;
  readonly m: number;
  /** Separate chaining buckets (empty arrays for open addressing). */
  readonly chains: readonly (readonly number[])[];
  /** Open-addressing slots (empty for chaining). */
  readonly slots: readonly OpenSlot[];
  readonly count: number;
  readonly collisions: number;
}

export interface HashEntryView {
  readonly key: number;
  readonly state: VisualState;
}

export interface HashSlotView {
  readonly index: number;
  readonly state: VisualState;
  readonly entries: readonly HashEntryView[];
  readonly tombstone: boolean;
}

/** Snapshot drawn by the hash table canvas. */
export interface HashState {
  readonly mode: HashMode;
  readonly m: number;
  readonly slots: readonly HashSlotView[];
  readonly count: number;
  readonly loadFactor: number;
  readonly collisions: number;
}
