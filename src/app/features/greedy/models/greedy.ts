import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';

/** Result of parsing user text input. */
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

// ── Activity selection ───────────────────────────────────────────
export interface Activity {
  readonly id: string;
  readonly start: number;
  readonly end: number;
}

export interface ActivityView extends Activity {
  readonly state: VisualState;
  /** Row on the timeline (changes when sorted → rows slide). */
  readonly row: number;
}

export interface ActivityState {
  readonly activities: readonly ActivityView[];
  readonly lastFinish: number | null;
  readonly selected: readonly string[];
  readonly horizon: number;
}

// ── Fractional knapsack ──────────────────────────────────────────
export interface KnapsackItem {
  readonly id: string;
  readonly weight: number;
  readonly value: number;
}

export interface KnapsackInput {
  readonly items: readonly KnapsackItem[];
  readonly capacity: number;
}

export interface KnapsackItemView extends KnapsackItem {
  readonly ratio: number | null;
  /** 0..1 – how much of the item is in the bag. */
  readonly taken: number;
  readonly state: VisualState;
}

export interface KnapsackState {
  readonly items: readonly KnapsackItemView[];
  readonly capacity: number;
  readonly remaining: number;
  readonly total: number;
  /** Best value when items cannot be split (shown in the summary). */
  readonly zeroOne?: number;
}

// ── Huffman ──────────────────────────────────────────────────────
export interface HuffmanCode {
  readonly char: string;
  readonly freq: number;
  readonly code: string;
}

export interface HuffmanState {
  readonly nodes: readonly GraphNodeDatum[];
  readonly edges: readonly GraphEdgeDatum[];
  readonly queue: readonly CellDatum[];
  readonly codes: readonly HuffmanCode[];
  readonly bits?: { readonly huffman: number; readonly fixed: number; readonly ascii: number };
}

// ── Job sequencing ───────────────────────────────────────────────
export interface Job {
  readonly id: string;
  readonly deadline: number;
  readonly profit: number;
}

export interface JobView extends Job {
  readonly state: VisualState;
  readonly slot: number | null;
}

export interface JobState {
  readonly jobs: readonly JobView[];
  readonly slots: readonly CellDatum[];
  readonly pointers: readonly CellPointer[];
  readonly profit: number;
}

// ── Coin change ──────────────────────────────────────────────────
export interface CoinInput {
  readonly coins: readonly number[];
  readonly amount: number;
}

export interface CoinStack {
  readonly coin: number;
  readonly count: number;
}

export interface CoinState {
  readonly coins: readonly CellDatum[];
  readonly pointers: readonly CellPointer[];
  readonly pile: readonly CoinStack[];
  readonly amount: number;
  readonly remaining: number;
  readonly greedyCount: number;
  /** Optimal (DP) solution – null when the amount cannot be made at all. */
  readonly optimal?: { readonly count: number; readonly pile: readonly CoinStack[] } | null;
}

/** Preset shown as a quick-pick chip next to an input. */
export interface InputPreset {
  readonly label: string;
  readonly text: string;
  readonly number?: number;
}
