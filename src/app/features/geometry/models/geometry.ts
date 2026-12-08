import { VisualState } from '../../../shared/visual/visual-state';

/** Point on the 0–100 × 0–100 plane (y grows upwards). */
export interface Point {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export type GeoAlgorithm = 'graham' | 'jarvis' | 'closest';
export type HullMode = Exclude<GeoAlgorithm, 'closest'>;

export interface GeoSegment {
  readonly id: string;
  readonly a: string;
  readonly b: string;
  readonly state: VisualState;
  readonly dashed?: boolean;
}

/** Snapshot drawn by the point plane. */
export interface GeoState {
  readonly points: Readonly<Record<string, VisualState>>;
  /** Small text next to a point (sort order, hull index…). */
  readonly labels: Readonly<Record<string, string>>;
  readonly segments: readonly GeoSegment[];
  /** Vertical divide line (closest pair), in plane x units. */
  readonly divideX?: number;
  /** Strip around the divide line, in plane x units. */
  readonly strip?: { readonly x1: number; readonly x2: number };
  /** Auxiliary list: Graham stack / hull so far / strip points. */
  readonly list: { readonly label: string; readonly items: readonly string[] };
  readonly result?: string;
}

export const PLANE_MIN = 0;
export const PLANE_MAX = 100;
export const MAX_POINTS = 40;
