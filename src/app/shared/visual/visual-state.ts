/**
 * Semantic highlight states shared by every renderer.
 * Each maps to a global `vs-<state>` CSS class in `src/styles.css`.
 */
export type VisualState =
  | 'default'
  | 'active'
  | 'compare'
  | 'swap'
  | 'sorted'
  | 'pivot'
  | 'visited'
  | 'frontier'
  | 'path'
  | 'found'
  | 'muted'
  | 'new'
  | 'removed'
  | 'wall';

export interface LegendItem {
  readonly state: VisualState;
  readonly label: string;
}

export const vsClass = (state: VisualState | undefined): string => `vs-${state ?? 'default'}`;
