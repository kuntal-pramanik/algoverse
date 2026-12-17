import { VisualState } from '../../../shared/visual/visual-state';
import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';

export type GraphAlgorithmId =
  | 'bfs'
  | 'dfs'
  | 'dijkstra'
  | 'bellman-ford'
  | 'prim'
  | 'kruskal'
  | 'topological-sort'
  | 'connected-components'
  | 'cycle-detection'
  | 'bipartite'
  | 'floyd-warshall'
  | 'scc'
  | 'articulation'
  | 'max-flow'
  | 'tarjan-scc'
  | 'euler-path'
  | 'zero-one-bfs'
  | 'bipartite-matching';

export const GRAPH_ALGORITHMS: readonly GraphAlgorithmId[] = [
  'bfs',
  'dfs',
  'dijkstra',
  'bellman-ford',
  'prim',
  'kruskal',
  'topological-sort',
  'connected-components',
  'cycle-detection',
  'bipartite',
  'floyd-warshall',
  'scc',
  'articulation',
  'max-flow',
  'tarjan-scc',
  'euler-path',
  'zero-one-bfs',
  'bipartite-matching',
];

/** Preset shown first when an algorithm is opened. */
export const DEFAULT_PRESET: Record<GraphAlgorithmId, string> = {
  bfs: 'social',
  dfs: 'social',
  dijkstra: 'city',
  'bellman-ford': 'negative-edge',
  prim: 'mesh',
  kruskal: 'mesh',
  'topological-sort': 'dag',
  'connected-components': 'islands',
  'cycle-detection': 'directed',
  bipartite: 'bipartite',
  'floyd-warshall': 'floyd',
  scc: 'scc',
  articulation: 'bridges',
  'max-flow': 'flow',
  'tarjan-scc': 'scc',
  'euler-path': 'house',
  'zero-one-bfs': 'toll',
  'bipartite-matching': 'jobs',
};

/** Algorithms that run from a chosen start vertex. */
export const NEEDS_START: readonly GraphAlgorithmId[] = [
  'bfs',
  'dfs',
  'dijkstra',
  'bellman-ford',
  'prim',
  'max-flow',
  'zero-one-bfs',
];

/** One element of the auxiliary data structure (queue, stack, priority queue, edge list). */
export interface DsItem {
  readonly id: string;
  readonly value: string;
  readonly caption?: string;
  readonly state?: VisualState;
}

export interface DsView {
  readonly label: string;
  readonly items: readonly DsItem[];
}

export interface ChipsView {
  readonly label: string;
  readonly chips: readonly string[];
}

export interface TableRow {
  readonly node: string;
  readonly value: string;
  readonly parent: string;
  readonly state?: VisualState;
}

/** Snapshot drawn by the graph algorithms page. */
export interface GraphState {
  readonly nodes: Readonly<Record<string, VisualState>>;
  readonly edges: Readonly<Record<string, VisualState>>;
  readonly subs: Readonly<Record<string, string>>;
  readonly structure: DsView;
  readonly chips?: ChipsView;
  readonly table: readonly TableRow[];
  readonly columns: readonly [string, string, string];
  readonly result?: string;
  /** Optional matrix (Floyd-Warshall distance table). */
  readonly matrix?: MatrixView;
  /** Per-edge label overrides, e.g. `flow/capacity`. */
  readonly edgeLabels?: Readonly<Record<string, string>>;
  /** Draw every edge reversed (Kosaraju pass 2). */
  readonly reversed?: boolean;
}

export interface MatrixView {
  readonly label: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly MatrixCell[])[];
}
