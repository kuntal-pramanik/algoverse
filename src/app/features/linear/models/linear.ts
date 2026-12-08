import { Frame } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';

/** A stored element with a stable identity (keeps animations smooth). */
export interface Item {
  readonly id: number;
  readonly value: number | string;
}

/** Result of running one operation on a structure. */
export interface OpResult<M, S> {
  readonly model: M;
  readonly frames: Frame<S>[];
  readonly code: readonly string[];
}

/** Generic "row of cells" snapshot (array, deque, linear queue). */
export interface CellsState {
  readonly cells: readonly CellDatum[];
  readonly pointers: readonly CellPointer[];
}

// ── Array ──────────────────────────────────────────────────────
export interface ArrayModel {
  readonly items: readonly Item[];
  readonly nextId: number;
  readonly capacity: number;
}

// ── Stack ──────────────────────────────────────────────────────
export interface StackModel {
  readonly items: readonly Item[];
  readonly nextId: number;
  readonly capacity: number;
}

export interface StackItemView extends Item {
  readonly state?: VisualState;
}

export interface StackState {
  readonly items: readonly StackItemView[];
  readonly capacity: number;
  /** Expression being scanned by the balanced-brackets demo. */
  readonly scan?: {
    readonly text: string;
    readonly index: number;
    readonly verdict?: 'ok' | 'bad';
  };
}

// ── Queue ──────────────────────────────────────────────────────
export type QueueMode = 'linear' | 'circular';

export interface QueueModel {
  readonly mode: QueueMode;
  readonly slots: readonly (Item | null)[];
  readonly front: number;
  readonly rear: number;
  readonly count: number;
  readonly nextId: number;
}

export interface QueueState {
  readonly mode: QueueMode;
  readonly slots: readonly CellDatum[];
  readonly front: number;
  readonly rear: number;
  readonly count: number;
}

// ── Deque ──────────────────────────────────────────────────────
export interface DequeModel {
  readonly items: readonly Item[];
  readonly nextId: number;
  readonly capacity: number;
}

// ── Linked list ───────────────────────────────────────────────
export type ListMode = 'singly' | 'doubly' | 'circular';

export interface ListModel {
  readonly mode: ListMode;
  readonly items: readonly Item[];
  readonly nextId: number;
}

export interface ListState {
  readonly nodes: readonly GraphNodeDatum[];
  readonly edges: readonly GraphEdgeDatum[];
}
