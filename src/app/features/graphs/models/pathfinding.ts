export type PathAlgorithmId =
  'bfs' | 'dfs' | 'dijkstra' | 'greedy' | 'astar' | 'bidirectional' | 'jps';

export const PATH_ALGORITHMS: readonly { id: PathAlgorithmId; label: string }[] = [
  { id: 'astar', label: 'A*' },
  { id: 'dijkstra', label: 'Dijkstra' },
  { id: 'bfs', label: 'BFS' },
  { id: 'dfs', label: 'DFS' },
  { id: 'greedy', label: 'Greedy best-first' },
  { id: 'bidirectional', label: 'Bidirectional' },
  { id: 'jps', label: 'Jump point' },
];

export type PaintTool = 'wall' | 'weight' | 'erase' | 'start' | 'end';

/** Cell kinds stored in the grid. */
export const EMPTY = 0;
export const WALL = 1;
export const WEIGHT = 2;
/** Cost of stepping onto a weighted cell (normal cells cost 1). */
export const WEIGHT_COST = 5;

export interface GridSpec {
  readonly rows: number;
  readonly cols: number;
  /** Row-major cell kinds (EMPTY / WALL / WEIGHT). */
  readonly cells: readonly number[];
  readonly start: number;
  readonly end: number;
}

/**
 * Compact frame: `marks` has one char per cell –
 * `.` untouched, `f` frontier, `v` visited, `b` visited from the end, `c` current, `p` path.
 */
export interface PathState {
  readonly marks: string;
  readonly visited: number;
  readonly frontier: number;
  readonly pathLength: number;
  readonly cost: number;
  readonly found: boolean | null;
}
