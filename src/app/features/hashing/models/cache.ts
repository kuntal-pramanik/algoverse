import { Frame } from '../../../shared/player/frame';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';

// ── LRU cache ────────────────────────────────────────────────────
export interface LruEntry {
  readonly id: number;
  readonly key: number;
  readonly value: number;
}

export interface LruModel {
  readonly capacity: number;
  /** Most recently used first; the last entry is evicted next. */
  readonly entries: readonly LruEntry[];
  readonly nextId: number;
  readonly hits: number;
  readonly misses: number;
}

export interface LruState {
  readonly nodes: readonly GraphNodeDatum[];
  readonly edges: readonly GraphEdgeDatum[];
  /** Hash map entries: key → node. */
  readonly map: readonly CellDatum[];
  readonly hits: number;
  readonly misses: number;
}

// ── Bloom filter ─────────────────────────────────────────────────
export interface BloomModel {
  readonly m: number;
  readonly k: number;
  readonly bits: readonly number[];
  readonly items: readonly string[];
}

export interface BloomState {
  readonly bits: readonly CellDatum[];
  readonly pointers: readonly CellPointer[];
  readonly items: readonly string[];
  /** Word currently being inserted / queried. */
  readonly word?: string;
  readonly verdict?: 'absent' | 'maybe' | 'false-positive' | 'inserted';
}

export interface Results<M, S> {
  readonly model: M;
  readonly frames: Frame<S>[];
  readonly code: readonly string[];
}
