export type CategoryId =
  | 'sorting'
  | 'searching'
  | 'linear'
  | 'techniques'
  | 'strings'
  | 'trees'
  | 'hashing'
  | 'graphs'
  | 'greedy'
  | 'dp'
  | 'backtracking'
  | 'math'
  | 'geometry'
  | 'analysis'
  | 'systems'
  | 'design'
  | 'os'
  | 'compiler'
  | 'games'
  | 'ml'
  | 'networks';

/** One labelled Big-O figure, e.g. `{ label: 'Worst', value: 'O(n²)' }` or `{ label: 'Push', value: 'O(1)' }`. */
export interface ComplexityDto {
  readonly label: string;
  readonly value: string;
}

export interface CategoryDto {
  readonly id: CategoryId;
  readonly title: string;
  readonly description: string;
  /** Short glyph shown in navigation (text, no icon font needed). */
  readonly glyph: string;
  /** Accent hue (hex) used for subtle tints of the category glyph. */
  readonly accent: string;
}

export interface TopicDto {
  readonly id: string;
  readonly category: CategoryId;
  readonly title: string;
  /** Router path without leading slash, e.g. `sorting/quick`. */
  readonly route: string;
  readonly summary: string;
  readonly complexity: readonly ComplexityDto[];
  readonly tags: readonly string[];
}
