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

/** Top-level navigation group of categories (sidebar sections). */
export type DomainId = 'core' | 'paradigms' | 'applied' | 'cs';

export interface DomainDto {
  readonly id: DomainId;
  readonly title: string;
}

/** One labelled Big-O figure, e.g. `{ label: 'Worst', value: 'O(n²)' }` or `{ label: 'Push', value: 'O(1)' }`. */
export interface ComplexityDto {
  readonly label: string;
  readonly value: string;
}

export interface CategoryDto {
  readonly id: CategoryId;
  /** Sidebar section the category belongs to. */
  readonly domain: DomainId;
  readonly title: string;
  readonly description: string;
  /** Line icon: SVG path data in a 24 × 24 box, centred on 12,12 (drawn by `.cat-glyph svg`). */
  readonly icon: string;
  /** Accent hue (hex) used for subtle tints of the category icon. */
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
