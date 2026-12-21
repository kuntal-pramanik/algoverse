import { VisualState } from '../../../shared/visual/visual-state';

/** Which group of algorithms is being measured. */
export type LabFamily = 'sorting' | 'searching';

export type SortLabId = 'bubble' | 'insertion' | 'selection' | 'merge' | 'quick' | 'heap';
export type SearchLabId = 'linear' | 'jump' | 'binary';
export type LabAlgorithmId = SortLabId | SearchLabId;

/** Shape of the generated input. Sorting uses the first four, searching the last two. */
export type LabShape = 'random' | 'sorted' | 'reversed' | 'nearly' | 'hit' | 'miss';

/** What is counted: element comparisons, element writes (moves) or both. */
export type LabMetric = 'comparisons' | 'writes' | 'total';

/** Axis scale of the growth chart. */
export type LabScale = 'linear' | 'log';

/** Growth classes the lab can recognise, slowest first. */
export type GrowthClass = '1' | 'log n' | '√n' | 'n' | 'n log n' | 'n²';

/** Raw operation counts of one algorithm on one input size (averaged over trials). */
export interface Measurement {
  readonly n: number;
  readonly comparisons: number;
  readonly writes: number;
}

export interface LabSeries {
  readonly id: LabAlgorithmId;
  readonly label: string;
  readonly state: VisualState;
  /** Points measured so far (grows frame by frame). */
  readonly points: readonly { readonly n: number; readonly ops: number }[];
  /** Best-fitting growth class once at least three sizes are measured. */
  readonly fit?: GrowthClass;
  /** Growth class the theory predicts for this input shape (comparisons only). */
  readonly expected?: GrowthClass;
}

/** Snapshot drawn by the lab page for one step of the experiment. */
export interface LabState {
  readonly sizes: readonly number[];
  readonly series: readonly LabSeries[];
  /** Size measured in this step (undefined on the intro frame). */
  readonly currentN?: number;
  readonly metric: LabMetric;
}

export interface LabConfig {
  readonly family: LabFamily;
  readonly algorithms: readonly LabAlgorithmId[];
  readonly shape: LabShape;
  readonly sizes: readonly number[];
  readonly metric: LabMetric;
  readonly seed: number;
}

export const SORT_LAB_IDS: readonly SortLabId[] = [
  'bubble',
  'insertion',
  'selection',
  'merge',
  'quick',
  'heap',
];
export const SEARCH_LAB_IDS: readonly SearchLabId[] = ['linear', 'jump', 'binary'];

export const LAB_LABELS: Readonly<Record<LabAlgorithmId, string>> = {
  bubble: 'Bubble',
  insertion: 'Insertion',
  selection: 'Selection',
  merge: 'Merge',
  quick: 'Quick',
  heap: 'Heap',
  linear: 'Linear',
  jump: 'Jump',
  binary: 'Binary',
};

/** One stable colour per algorithm, taken from the shared visual states. */
export const LAB_STATES: Readonly<Record<LabAlgorithmId, VisualState>> = {
  bubble: 'swap',
  insertion: 'compare',
  selection: 'pivot',
  merge: 'sorted',
  quick: 'active',
  heap: 'visited',
  linear: 'swap',
  jump: 'compare',
  binary: 'sorted',
};

export const SHAPE_LABELS: Readonly<Record<LabShape, string>> = {
  random: 'Random order',
  sorted: 'Already sorted',
  reversed: 'Reversed',
  nearly: 'Nearly sorted',
  hit: 'Target present (average)',
  miss: 'Target missing (worst case)',
};

export const SORT_SHAPES: readonly LabShape[] = ['random', 'sorted', 'reversed', 'nearly'];
export const SEARCH_SHAPES: readonly LabShape[] = ['hit', 'miss'];

/** Growth the theory predicts for each algorithm and input shape (comparisons). */
export const EXPECTED: Readonly<Record<LabAlgorithmId, Partial<Record<LabShape, GrowthClass>>>> = {
  bubble: { random: 'n²', sorted: 'n', reversed: 'n²', nearly: 'n' },
  insertion: { random: 'n²', sorted: 'n', reversed: 'n²', nearly: 'n' },
  selection: { random: 'n²', sorted: 'n²', reversed: 'n²', nearly: 'n²' },
  merge: { random: 'n log n', sorted: 'n log n', reversed: 'n log n', nearly: 'n log n' },
  quick: { random: 'n log n', sorted: 'n²', reversed: 'n²', nearly: 'n²' },
  heap: { random: 'n log n', sorted: 'n log n', reversed: 'n log n', nearly: 'n log n' },
  linear: { hit: 'n', miss: 'n' },
  jump: { hit: '√n', miss: '√n' },
  binary: { hit: 'log n', miss: 'log n' },
};

export const METRIC_LABELS: Readonly<Record<LabMetric, string>> = {
  comparisons: 'Comparisons',
  writes: 'Writes (moves)',
  total: 'Comparisons + writes',
};

export const SIZE_PRESETS: readonly number[] = [256, 512, 1024, 2048, 4096];
export const MIN_LAB_N = 4;
export const MAX_LAB_N = 4096;
export const MAX_LAB_SIZES = 12;
