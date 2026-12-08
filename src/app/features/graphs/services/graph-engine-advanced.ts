import type { AlgorithmInfo } from '../../../shared/player/frame';
import type { VisualState } from '../../../shared/visual/visual-state';
import type { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';
import type { DsItem } from '../models/graph';
// Type-only imports keep this file free of a runtime cycle with graph-engine.ts.
import type { Graph, GraphTracer } from './graph-engine';

export type AdvancedAlgorithmId =
  | 'connected-components'
  | 'cycle-detection'
  | 'bipartite'
  | 'floyd-warshall'
  | 'scc'
  | 'articulation'
  | 'max-flow';

/** Distinct states used to colour groups (components, SCCs). */
export const GROUP_STATES: readonly VisualState[] = [
  'visited',
  'found',
  'pivot',
  'compare',
  'frontier',
  'path',
  'new',
  'swap',
];

const inf = (n: number): string => (n === Infinity ? '∞' : String(n));

export const ADVANCED_INFO: Record<AdvancedAlgorithmId, AlgorithmInfo> = {
  'connected-components': {
    id: 'connected-components',
    name: 'Connected Components',
    pseudocode: [
      'comp ← 0; label[*] ← none',
      'for each vertex v',
      '  if label[v] ≠ none: continue',
      '  comp ← comp + 1; label[v] ← comp; queue ← [v]',
      '  while queue is not empty: u ← queue.dequeue()',
      '    for each neighbour w of u with no label',
      '      label[w] ← comp; queue.enqueue(w)',
      'done – comp = number of components',
    ],
  },
  'cycle-detection': {
    id: 'cycle-detection',
    name: 'Cycle Detection (DFS)',
    pseudocode: [
      'colour[*] ← white',
      'for each white vertex s: dfs(s)',
      'dfs(u): colour[u] ← grey      ▸ on the current path',
      '  for each neighbour v of u',
      '    if v is grey (directed) / seen and ≠ parent (undirected): cycle!',
      '    if v is white: parent[v] ← u; dfs(v)',
      '  colour[u] ← black            ▸ fully explored',
      'no back edge anywhere → the graph has no cycle',
    ],
  },
  bipartite: {
    id: 'bipartite',
    name: 'Bipartite Check (BFS 2-colouring)',
    pseudocode: [
      'side[*] ← none',
      'for each vertex s with no side: side[s] ← 0; queue ← [s]',
      '  while queue is not empty: u ← queue.dequeue()',
      '    for each neighbour v of u',
      '      if side[v] = none: side[v] ← 1 − side[u]; enqueue v',
      '      else if side[v] = side[u]: conflict → not bipartite',
      'every edge joins opposite sides → bipartite',
    ],
  },
  'floyd-warshall': {
    id: 'floyd-warshall',
    name: 'Floyd-Warshall',
    pseudocode: [
      'dist[i][j] ← w(i, j); 0 on the diagonal; ∞ otherwise',
      'for each k                     ▸ newly allowed stop-over',
      '  for each i',
      '    for each j',
      '      if dist[i][k] + dist[k][j] < dist[i][j]',
      '        dist[i][j] ← dist[i][k] + dist[k][j]',
      'if some dist[i][i] < 0: negative cycle',
      'done – dist holds every shortest distance',
    ],
  },
  scc: {
    id: 'scc',
    name: "Kosaraju's SCC",
    pseudocode: [
      'pass 1: DFS every unvisited vertex',
      '  dfs1(u): mark u; for v in adj[u]: if unmarked: dfs1(v)',
      '  stack.push(u)                ▸ u is finished',
      'reverse every edge',
      'pass 2: while stack not empty: u ← stack.pop()',
      '  if u has no component: c ← c + 1; dfs2(u)',
      'dfs2(u): comp[u] ← c; for v in reversed adj[u]: if no comp: dfs2(v)',
      'done – each colour is one strongly connected component',
    ],
  },
  articulation: {
    id: 'articulation',
    name: 'Bridges & Articulation Points (Tarjan)',
    pseudocode: [
      'time ← 0; for each unvisited s: dfs(s, parent = none)',
      'dfs(u): disc[u] ← low[u] ← ++time',
      '  for each neighbour v of u (skip the edge to parent)',
      '    if v visited: low[u] ← min(low[u], disc[v])    ▸ back edge',
      '    else: dfs(v); low[u] ← min(low[u], low[v])',
      '      if low[v] > disc[u]: edge u–v is a bridge',
      '      if low[v] ≥ disc[u] and u is not a root: u is an articulation point',
      'a root is an articulation point if it has ≥ 2 DFS children',
    ],
  },
  'max-flow': {
    id: 'max-flow',
    name: 'Edmonds-Karp Max Flow',
    pseudocode: [
      'flow ← 0 on every edge',
      'while BFS finds an s → t path in the residual graph',
      '  bottleneck ← min residual capacity along the path',
      '  for each edge on the path',
      '    forward: flow += bottleneck; backward: flow −= bottleneck',
      '  maxFlow ← maxFlow + bottleneck',
      'no augmenting path left → the flow is maximum',
      'min cut = edges from vertices BFS reached to the rest',
    ],
  },
};

export const ADVANCED_INTRO: Record<
  AdvancedAlgorithmId,
  (s: string, target: string | null) => string
> = {
  'connected-components': () =>
    'Goal: split the graph into "islands" – groups of vertices that can reach each other. Start a BFS from any unlabelled vertex; everything it reaches belongs to the same component. Repeat until every vertex has a label.',
  'cycle-detection': () =>
    'Goal: find out whether the graph contains a cycle (a route that comes back to where it started). DFS keeps track of the vertices on its current path; reaching one of them again means we went round in a loop.',
  bipartite: () =>
    'Goal: decide whether the vertices can be split into two sides so that every edge goes across (like students and clubs). BFS paints neighbours with opposite colours; if an edge ever joins two vertices of the same colour, the graph has an odd cycle and cannot be split.',
  'floyd-warshall': () =>
    'Goal: the shortest distance between EVERY pair of vertices. Floyd-Warshall starts with direct roads only, then in round k also allows travelling through vertex k – after the last round every possible stop-over has been considered.',
  scc: () =>
    'Goal: find strongly connected components – groups where every vertex can reach every other along the arrows. Kosaraju runs DFS twice: first to record finishing order, then on the reversed graph in reverse finishing order; each second-pass tree is one group.',
  articulation: () =>
    'Goal: find the weak spots of a network – bridges (edges) and articulation points (vertices) whose removal disconnects the graph. Tarjan\'s DFS gives every vertex a discovery time and a "low-link": the earliest vertex it can reach through its subtree plus one back edge.',
  'max-flow': (s, t) =>
    `Goal: push as much "water" as possible from source ${s} to sink ${t} without exceeding any pipe's capacity. Edmonds-Karp repeatedly finds the shortest path that still has spare capacity (BFS on the residual graph) and pushes its bottleneck amount.`,
};

const ids = (
  items: string[],
  state: (v: string, i: number) => VisualState | undefined,
  caption?: (v: string) => string,
): DsItem[] =>
  items.map((v, i) => ({ id: `${v}#${i}`, value: v, state: state(v, i), caption: caption?.(v) }));

// ── Connected components ─────────────────────────────────────────

export function connectedComponents(t: GraphTracer, g: Graph): number {
  const label = new Map<string, number>();
  let comp = 0;
  let queue: string[] = [];
  const groups: string[][] = [];
  t.columns = ['node', 'component', 'reached from'];
  const from = new Map<string, string>();
  t.structure = () => ({
    label: 'BFS queue',
    items: ids(queue, (_, i) => (i === 0 ? 'active' : 'frontier')),
  });
  t.chips = () => ({
    label: `Components found: ${comp}`,
    chips: groups.map((m) => `{${m.join(',')}}`),
  });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: label.has(v) ? `C${label.get(v)}` : '–',
      parent: from.get(v) ?? '–',
      state: label.has(v) ? GROUP_STATES[(label.get(v)! - 1) % GROUP_STATES.length] : undefined,
    }));
  t.snap('Every vertex starts without a component label.', 0, {
    V: g.ids.length,
    E: g.edges.length,
  });
  for (const v of g.ids) {
    if (label.has(v)) {
      t.hot([[v, 'active']]);
      t.snap(
        `${v} already belongs to component C${label.get(v)} – nothing new to explore from it.`,
        2,
        { v, comp },
      );
      continue;
    }
    comp++;
    const tone = GROUP_STATES[(comp - 1) % GROUP_STATES.length];
    label.set(v, comp);
    groups.push([v]);
    queue = [v];
    t.node.set(v, tone);
    t.sub.set(v, `C${comp}`);
    t.snap(
      `${v} has no label yet, so it starts a brand-new component C${comp}. BFS from ${v} will collect everything connected to it.`,
      3,
      { v, comp },
    );
    while (queue.length) {
      const u = queue[0];
      queue = queue.slice(1);
      t.hot([[u, 'active']]);
      t.snap(`Take ${u} from the queue and look at its neighbours.`, 4, {
        u,
        comp,
        queue: queue.length,
      });
      for (const { to: w, edge } of g.neighbours(u)) {
        if (label.has(w)) continue;
        label.set(w, comp);
        from.set(w, u);
        groups[comp - 1].push(w);
        queue = [...queue, w];
        t.node.set(w, tone);
        t.edge.set(edge, tone);
        t.sub.set(w, `C${comp}`);
        t.snap(
          `${w} is reachable from ${u} via an edge, so it is in the same island: label[${w}] = C${comp}. Enqueue it.`,
          6,
          { u, w, comp },
        );
      }
    }
    t.snap(
      `The queue is empty – component C${comp} is complete: {${groups[comp - 1].join(', ')}}.`,
      4,
      { comp, size: groups[comp - 1].length },
    );
  }
  t.result = `${comp} connected component${comp === 1 ? '' : 's'}: ${groups.map((m) => `{${m.join(',')}}`).join(' ')}`;
  t.snap(
    `Every vertex has a label. The graph has ${comp} connected component${comp === 1 ? '' : 's'}${comp > 1 ? ' – no edge joins different colours' : ''}.`,
    7,
    { components: comp },
  );
  return comp;
}

// ── Cycle detection ──────────────────────────────────────────────

export function cycleDetection(t: GraphTracer, g: Graph): string[] | null {
  const directed = g.preset.directed;
  const colour = new Map<string, 'white' | 'grey' | 'black'>(g.ids.map((v) => [v, 'white']));
  const parent = new Map<string, string>();
  const parentEdge = new Map<string, string>();
  const path: string[] = [];
  let cycle: string[] | null = null;
  t.columns = ['node', 'colour', 'parent'];
  t.structure = () => ({
    label: 'Current DFS path (recursion stack)',
    items: ids(path, (_, i) => (i === path.length - 1 ? 'active' : 'frontier')),
  });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: colour.get(v)!,
      parent: parent.get(v) ?? '–',
      state:
        colour.get(v) === 'grey' ? 'frontier' : colour.get(v) === 'black' ? 'visited' : undefined,
    }));
  t.snap(
    directed
      ? 'Directed graph: white = not seen, grey = on the current DFS path, black = finished. An arrow into a grey vertex closes a loop.'
      : 'Undirected graph: an edge to an already-seen vertex that is not the one we came from closes a loop.',
    0,
    { directed },
  );

  const markCycle = (u: string, v: string, closing: string) => {
    const nodes = [v];
    let c = u;
    const chain: string[] = [];
    while (c !== v) {
      chain.unshift(c);
      c = parent.get(c)!;
    }
    nodes.push(...chain);
    cycle = nodes;
    for (const n of nodes) t.node.set(n, 'removed');
    for (const n of chain) t.edge.set(parentEdge.get(n)!, 'removed');
    t.edge.set(closing, 'removed');
  };

  const dfs = (u: string, viaEdge: string | null): boolean => {
    colour.set(u, 'grey');
    path.push(u);
    t.node.set(u, 'frontier');
    t.hot([[u, 'active']]);
    t.snap(`Enter ${u}: colour it grey – it is now on the current path ${path.join(' → ')}.`, 2, {
      u,
      depth: path.length,
    });
    for (const { to: v, edge } of g.neighbours(u)) {
      if (!directed && edge === viaEdge) continue;
      const c = colour.get(v)!;
      if (c === 'grey' || (!directed && c === 'black')) {
        markCycle(u, v, edge);
        t.result = `Cycle found: ${cycle!.join(' → ')} → ${v}`;
        t.snap(
          directed
            ? `${u} → ${v}: ${v} is grey, i.e. still on the current path. Following this arrow leads back to ${v}, so there is a cycle: ${cycle!.join(' → ')} → ${v}.`
            : `${u} – ${v}: ${v} was already visited and it is not the vertex we came from, so we found a second route back to it – a cycle: ${cycle!.join(' – ')} – ${v}.`,
          4,
          { u, v, cycle: true },
        );
        return true;
      }
      if (c === 'black') {
        t.hot([[v, 'compare']], [[edge, 'compare']]);
        t.snap(
          `${u} → ${v}: ${v} is black (fully explored, not on the current path) – this arrow cannot close a loop.`,
          4,
          { u, v },
        );
        continue;
      }
      parent.set(v, u);
      parentEdge.set(v, edge);
      t.edge.set(edge, 'path');
      t.hot([[v, 'compare']], [[edge, 'active']]);
      t.snap(`${v} is white (never seen) – go deeper: parent[${v}] = ${u}.`, 5, { u, v });
      if (dfs(v, edge)) return true;
    }
    colour.set(u, 'black');
    path.pop();
    t.node.set(u, 'visited');
    t.snap(
      `All neighbours of ${u} explored without finding a loop – colour ${u} black and step back.`,
      6,
      { u },
    );
    return false;
  };

  for (const s of g.ids) {
    if (colour.get(s) !== 'white') continue;
    t.hot([[s, 'active']]);
    t.snap(`${s} is still white – start a DFS from it.`, 1, { s });
    if (dfs(s, null)) {
      t.snap(`Stop: one cycle is enough to answer "does the graph have a cycle?" – yes.`, 4, {
        cycle: true,
      });
      return cycle;
    }
  }
  t.result = 'No cycle – the graph is acyclic';
  t.snap(
    directed
      ? 'Every vertex is black and no arrow ever pointed into a grey vertex – the graph is a DAG (no cycle).'
      : 'Every edge led to a new vertex – the graph is a forest (no cycle).',
    7,
    { cycle: false },
  );
  return null;
}

// ── Bipartite ────────────────────────────────────────────────────

export function bipartite(t: GraphTracer, g: Graph): boolean {
  const side = new Map<string, 0 | 1>();
  const tone: [VisualState, VisualState] = ['visited', 'pivot'];
  let queue: string[] = [];
  t.columns = ['node', 'side', 'coloured from'];
  const from = new Map<string, string>();
  t.structure = () => ({
    label: 'BFS queue',
    items: ids(queue, (_, i) => (i === 0 ? 'active' : 'frontier')),
  });
  t.chips = () => ({
    label: 'Sides so far',
    chips: [
      `0: {${g.ids.filter((v) => side.get(v) === 0).join(',')}}`,
      `1: {${g.ids.filter((v) => side.get(v) === 1).join(',')}}`,
    ],
  });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: side.has(v) ? String(side.get(v)) : '–',
      parent: from.get(v) ?? '–',
      state: side.has(v) ? tone[side.get(v)!] : undefined,
    }));
  t.snap('No vertex has a side yet.', 0, { V: g.ids.length });
  for (const s of g.ids) {
    if (side.has(s)) continue;
    side.set(s, 0);
    queue = [s];
    t.node.set(s, tone[0]);
    t.sub.set(s, 'side 0');
    t.snap(`${s} has no side: put it on side 0 and start a BFS from it.`, 1, { s, side: 0 });
    while (queue.length) {
      const u = queue[0];
      queue = queue.slice(1);
      const su = side.get(u)!;
      t.hot([[u, 'active']]);
      t.snap(`Take ${u} (side ${su}). Every neighbour must go on side ${1 - su}.`, 2, {
        u,
        'side[u]': su,
      });
      for (const { to: v, edge } of g.neighbours(u)) {
        if (!side.has(v)) {
          side.set(v, (1 - su) as 0 | 1);
          from.set(v, u);
          queue = [...queue, v];
          t.node.set(v, tone[1 - su]);
          t.sub.set(v, `side ${1 - su}`);
          t.edge.set(edge, 'path');
          t.snap(
            `${v} has no side: side[${v}] = 1 − side[${u}] = 1 − ${su} = ${1 - su}. Enqueue ${v}.`,
            4,
            { u, v, 'side[v]': 1 - su },
          );
        } else if (side.get(v) === su) {
          t.node.set(u, 'removed');
          t.node.set(v, 'removed');
          t.edge.set(edge, 'removed');
          t.result = `Not bipartite – edge ${u}–${v} joins two side-${su} vertices`;
          t.snap(
            `Conflict! ${u} and ${v} are both on side ${su}, yet they share an edge. Whatever we do, this edge stays inside one side – the graph contains an odd-length cycle, so it is NOT bipartite.`,
            5,
            { u, v, 'side[u]': su, 'side[v]': su, bipartite: false },
          );
          return false;
        } else {
          t.hot([[v, 'compare']], [[edge, 'compare']]);
          t.snap(
            `${u}–${v}: ${v} is already on side ${side.get(v)}, the opposite side – consistent.`,
            5,
            { u, v },
          );
        }
      }
    }
  }
  const a = g.ids.filter((v) => side.get(v) === 0);
  const b = g.ids.filter((v) => side.get(v) === 1);
  t.result = `Bipartite: {${a.join(',')}} | {${b.join(',')}}`;
  t.snap(
    `Every edge connects side 0 with side 1 – the graph IS bipartite: {${a.join(', ')}} and {${b.join(', ')}}.`,
    6,
    { bipartite: true },
  );
  return true;
}

// ── Floyd-Warshall ───────────────────────────────────────────────

export function floydWarshall(t: GraphTracer, g: Graph): number[][] {
  const n = g.ids.length;
  const idx = new Map(g.ids.map((v, i) => [v, i]));
  const d: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
  );
  for (const a of g.arcs()) {
    const i = idx.get(a.from)!;
    const j = idx.get(a.to)!;
    d[i][j] = Math.min(d[i][j], a.w);
  }
  let hot = new Map<string, VisualState>();
  let k = -1;
  let updates: DsItem[] = [];
  t.matrix = () => ({
    label: k < 0 ? 'dist (direct roads only)' : `dist after allowing stop-overs up to ${g.ids[k]}`,
    headers: g.ids,
    rows: d.map((row, i) =>
      row.map<MatrixCell>((v, j) => ({
        value: inf(v),
        state: hot.get(`${i},${j}`) ?? (k >= 0 && (i === k || j === k) ? 'frontier' : undefined),
      })),
    ),
  });
  t.structure = () => ({ label: 'Improvements in this round', items: updates });
  t.snap(
    'Start with direct roads only: dist[i][j] = weight of i → j, 0 on the diagonal and ∞ where there is no road.',
    0,
    { V: n },
  );
  let checks = 0;
  for (k = 0; k < n; k++) {
    const K = g.ids[k];
    updates = [];
    hot = new Map();
    t.node.clear();
    t.node.set(K, 'active');
    t.snap(
      `Round ${k + 1}: now every route may also pass through ${K}. Row ${K} and column ${K} hold the distances to and from ${K}.`,
      1,
      { k: K },
    );
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === k || j === k || i === j) continue;
        if (d[i][k] === Infinity || d[k][j] === Infinity) continue;
        checks++;
        const I = g.ids[i];
        const J = g.ids[j];
        const via = d[i][k] + d[k][j];
        const better = via < d[i][j];
        hot = new Map<string, VisualState>([
          [`${i},${k}`, 'compare'],
          [`${k},${j}`, 'compare'],
          [`${i},${j}`, better ? 'swap' : 'active'],
        ]);
        t.hot([
          [I, 'compare'],
          [J, 'compare'],
        ]);
        const calc = `dist[${I}][${K}] + dist[${K}][${J}] = ${d[i][k]} + ${d[k][j]} = ${via}`;
        if (better) {
          const old = d[i][j];
          d[i][j] = via;
          updates = [
            ...updates,
            { id: `${I}${J}`, value: `${I}${J}`, caption: String(via), state: 'found' },
          ];
          t.snap(
            `${calc} is shorter than the current dist[${I}][${J}] = ${inf(old)} → going through ${K} helps, update it to ${via}.`,
            5,
            {
              i: I,
              j: J,
              k: K,
              via: calc,
              old: inf(old),
              new: via,
            },
          );
        } else {
          t.snap(
            `${calc}, not shorter than dist[${I}][${J}] = ${inf(d[i][j])} → keep the old value.`,
            4,
            { i: I, j: J, k: K, via: calc },
          );
        }
      }
    }
    hot = new Map();
    t.node.set(K, 'visited');
    t.snap(
      `Round ${k + 1} done: ${updates.length} distance${updates.length === 1 ? '' : 's'} improved by stopping at ${K}.`,
      1,
      { k: K, improved: updates.length },
    );
  }
  k = n - 1;
  const negative = g.ids.filter((_, i) => d[i][i] < 0);
  if (negative.length) {
    negative.forEach((v) => t.node.set(v, 'removed'));
    t.result = `Negative cycle through ${negative.join(', ')}`;
    t.snap(
      `dist[v][v] < 0 for ${negative.join(', ')}: going round a loop makes the trip cheaper forever – a negative cycle.`,
      6,
      { negativeCycle: true },
    );
  } else {
    t.result = `All-pairs shortest paths computed (${n}×${n}, ${checks} checks)`;
    t.snap(
      `Done – every cell is the shortest distance from its row vertex to its column vertex (${checks} comparisons, O(V³)).`,
      7,
      { checks },
    );
  }
  return d;
}

// ── Kosaraju SCC ─────────────────────────────────────────────────

export function kosaraju(t: GraphTracer, g: Graph): string[][] {
  const seen = new Set<string>();
  let stack: string[] = [];
  const finish = new Map<string, number>();
  t.columns = ['node', 'finish', 'component'];
  const comp = new Map<string, number>();
  const groups: string[][] = [];
  t.structure = () => ({
    label: 'Finish stack (top on the right)',
    items: ids(stack, (_, i) => (i === stack.length - 1 ? 'active' : 'visited')),
  });
  t.chips = () => ({ label: 'Components', chips: groups.map((m) => `{${m.join(',')}}`) });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: finish.has(v) ? `#${finish.get(v)}` : '–',
      parent: comp.has(v) ? `S${comp.get(v)}` : '–',
      state: comp.has(v) ? GROUP_STATES[(comp.get(v)! - 1) % GROUP_STATES.length] : undefined,
    }));
  t.snap('Pass 1: run DFS and record the order in which vertices FINISH.', 0, {});
  const dfs1 = (u: string) => {
    seen.add(u);
    t.node.set(u, 'frontier');
    t.hot([[u, 'active']]);
    t.snap(`Visit ${u} and follow its outgoing arrows to vertices not seen yet.`, 1, { u });
    for (const { to: v, edge } of g.neighbours(u)) {
      if (seen.has(v)) continue;
      t.edge.set(edge, 'path');
      dfs1(v);
    }
    stack = [...stack, u];
    finish.set(u, stack.length);
    t.node.set(u, 'visited');
    t.sub.set(u, `f=${stack.length}`);
    t.snap(
      `${u} has no unvisited neighbours left – it finishes as #${stack.length}; push it on the stack.`,
      2,
      { u, finish: stack.length },
    );
  };
  for (const v of g.ids) {
    if (!seen.has(v)) dfs1(v);
  }
  // reverse graph
  const radj = new Map<string, { to: string; edge: string }[]>(g.ids.map((v) => [v, []]));
  for (const e of g.edges) radj.get(e.to)!.push({ to: e.from, edge: e.id });
  t.node.clear();
  t.edge.clear();
  t.reversed = true;
  t.snap(
    'Reverse every arrow. A strongly connected group stays the same when reversed, but arrows that LEAVE a group now point into it – so DFS can no longer escape a group.',
    3,
    { reversed: true },
  );
  let c = 0;
  while (stack.length) {
    const u = stack[stack.length - 1];
    stack = stack.slice(0, -1);
    if (comp.has(u)) {
      t.hot([[u, 'muted']]);
      t.snap(`Pop ${u}: it already belongs to S${comp.get(u)}.`, 4, { u });
      continue;
    }
    c++;
    const tone = GROUP_STATES[(c - 1) % GROUP_STATES.length];
    groups.push([]);
    t.snap(
      `Pop ${u} (latest finisher not yet grouped): start component S${c} with a DFS on the reversed graph.`,
      5,
      { u, component: c },
    );
    const todo = [u];
    comp.set(u, c);
    while (todo.length) {
      const x = todo.pop()!;
      groups[c - 1].push(x);
      t.node.set(x, tone);
      t.sub.set(x, `S${c}`);
      t.snap(
        `${x} is reachable along reversed arrows without leaving the group, so ${x} joins S${c}.`,
        6,
        { v: x, component: c },
      );
      for (const { to: y, edge } of radj.get(x)!) {
        if (comp.has(y)) continue;
        comp.set(y, c);
        t.edge.set(edge, tone);
        todo.push(y);
      }
    }
  }
  t.reversed = false;
  t.result = `${c} strongly connected component${c === 1 ? '' : 's'}: ${groups.map((m) => `{${m.join(',')}}`).join(' ')}`;
  t.snap(
    `Done – ${c} strongly connected component${c === 1 ? '' : 's'}. Inside each colour every vertex can reach every other by following arrows.`,
    7,
    { components: c },
  );
  return groups;
}

// ── Bridges & articulation points ────────────────────────────────

export function articulation(t: GraphTracer, g: Graph): { bridges: string[]; points: string[] } {
  const disc = new Map<string, number>();
  const low = new Map<string, number>();
  const bridges: string[] = [];
  const points = new Set<string>();
  let time = 0;
  const path: string[] = [];
  const subOf = (v: string) => `${disc.get(v)}/${low.get(v)}`;
  t.columns = ['node', 'disc', 'low'];
  t.structure = () => ({
    label: 'DFS path',
    items: ids(path, (_, i) => (i === path.length - 1 ? 'active' : 'frontier')),
  });
  t.chips = () => ({
    label: 'Bridges & cut vertices',
    chips: [...bridges.map((b) => `bridge ${b}`), ...[...points].map((p) => `cut ${p}`)],
  });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: disc.has(v) ? String(disc.get(v)) : '–',
      parent: low.has(v) ? String(low.get(v)) : '–',
      state: points.has(v) ? 'pivot' : disc.has(v) ? 'visited' : undefined,
    }));
  t.snap(
    "Labels under each vertex will read disc/low. low[u] = smallest discovery time reachable from u's subtree using at most one back edge.",
    0,
    {},
  );

  const dfs = (u: string, viaEdge: string | null, isRoot: boolean) => {
    disc.set(u, ++time);
    low.set(u, time);
    path.push(u);
    t.node.set(u, 'frontier');
    t.sub.set(u, subOf(u));
    t.hot([[u, 'active']]);
    t.snap(`Discover ${u}: disc[${u}] = low[${u}] = ${time}.`, 1, { u, disc: time, low: time });
    let children = 0;
    for (const { to: v, edge } of g.neighbours(u)) {
      if (edge === viaEdge) continue;
      if (disc.has(v)) {
        if (disc.get(v)! < low.get(u)!) {
          const old = low.get(u)!;
          low.set(u, disc.get(v)!);
          t.sub.set(u, subOf(u));
          t.hot(
            [
              [u, 'active'],
              [v, 'compare'],
            ],
            [[edge, 'compare']],
          );
          t.snap(
            `Back edge ${u}–${v}: ${u} can jump back to ${v} (disc ${disc.get(v)}). low[${u}] = min(${old}, ${disc.get(v)}) = ${low.get(u)}.`,
            3,
            {
              u,
              v,
              'low[u]': low.get(u)!,
            },
          );
        }
        continue;
      }
      children++;
      t.edge.set(edge, 'path');
      dfs(v, edge, false);
      const old = low.get(u)!;
      low.set(u, Math.min(old, low.get(v)!));
      t.sub.set(u, subOf(u));
      t.hot(
        [
          [u, 'active'],
          [v, 'compare'],
        ],
        [[edge, 'active']],
      );
      t.snap(
        `Back at ${u} from child ${v}: low[${u}] = min(low[${u}], low[${v}]) = min(${old}, ${low.get(v)}) = ${low.get(u)}.`,
        4,
        {
          u,
          v,
          'low[v]': low.get(v)!,
          'disc[u]': disc.get(u)!,
        },
      );
      if (low.get(v)! > disc.get(u)!) {
        bridges.push(`${u}–${v}`);
        t.edge.set(edge, 'removed');
        t.snap(
          `low[${v}] = ${low.get(v)} > disc[${u}] = ${disc.get(u)}: nothing below ${v} can reach ${u} or above without this edge → ${u}–${v} is a BRIDGE.`,
          5,
          {
            bridge: `${u}–${v}`,
          },
        );
      }
      if (!isRoot && low.get(v)! >= disc.get(u)! && !points.has(u)) {
        points.add(u);
        t.snap(
          `low[${v}] = ${low.get(v)} ≥ disc[${u}] = ${disc.get(u)}: ${v}'s subtree can only reach the rest through ${u} → ${u} is an ARTICULATION POINT.`,
          6,
          {
            cut: u,
          },
        );
      }
    }
    if (isRoot && children >= 2) {
      points.add(u);
      t.snap(
        `${u} is a DFS root with ${children} children – removing it separates them, so ${u} is an articulation point.`,
        7,
        { cut: u, children },
      );
    }
    path.pop();
    t.node.set(u, points.has(u) ? 'pivot' : 'visited');
  };

  for (const s of g.ids) if (!disc.has(s)) dfs(s, null, true);
  for (const v of points) t.node.set(v, 'pivot');
  t.result =
    bridges.length || points.size
      ? `Bridges: ${bridges.join(', ') || 'none'} · Articulation points: ${[...points].join(', ') || 'none'}`
      : 'No bridges or articulation points – the network survives any single failure';
  t.snap(
    `Done. Bridges (red edges): ${bridges.join(', ') || 'none'}. Articulation points (highlighted vertices): ${[...points].join(', ') || 'none'}.`,
    7,
    { bridges: bridges.length, cuts: points.size },
  );
  return { bridges, points: [...points] };
}

// ── Edmonds-Karp max flow ────────────────────────────────────────

export function maxFlow(
  t: GraphTracer,
  g: Graph,
  s: string,
  sink: string,
): { value: number; cut: string[] } {
  const flow = new Map<string, number>(g.edges.map((e) => [e.id, 0]));
  const cap = new Map<string, number>(g.edges.map((e) => [e.id, Math.max(0, e.w)]));
  interface Step {
    readonly to: string;
    readonly edge: string;
    readonly forward: boolean;
  }
  const out = new Map<string, Step[]>(g.ids.map((v) => [v, []]));
  for (const e of g.edges) {
    out.get(e.from)!.push({ to: e.to, edge: e.id, forward: true });
    out.get(e.to)!.push({ to: e.from, edge: e.id, forward: false });
  }
  const residual = (st: Step) =>
    st.forward ? cap.get(st.edge)! - flow.get(st.edge)! : flow.get(st.edge)!;
  let total = 0;
  const augments: string[] = [];
  let pathItems: DsItem[] = [];
  const reached = new Set<string>();
  const parent = new Map<string, Step & { from: string }>();
  t.edgeLabels = () =>
    Object.fromEntries(g.edges.map((e) => [e.id, `${flow.get(e.id)}/${cap.get(e.id)}`]));
  t.columns = ['node', 'reached', 'via'];
  t.structure = () => ({ label: 'Augmenting path', items: pathItems });
  t.chips = () => ({ label: `Max flow so far: ${total}`, chips: augments });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: reached.has(v) ? 'yes' : '–',
      parent: parent.get(v)?.from ?? '–',
      state: reached.has(v) ? 'visited' : undefined,
    }));
  const paint = () => {
    for (const e of g.edges) {
      const f = flow.get(e.id)!;
      t.edge.set(e.id, f === 0 ? 'default' : f === cap.get(e.id) ? 'pivot' : 'visited');
    }
  };
  t.node.set(s, 'frontier');
  t.node.set(sink, 'found');
  t.sub.set(s, 'source');
  t.sub.set(sink, 'sink');
  t.snap(`Every pipe starts empty. Labels show flow/capacity. Source ${s}, sink ${sink}.`, 0, {
    source: s,
    sink,
  });

  for (let round = 1; round <= 200; round++) {
    reached.clear();
    parent.clear();
    reached.add(s);
    const queue = [s];
    t.node.clear();
    t.node.set(s, 'frontier');
    t.node.set(sink, 'found');
    while (queue.length && !reached.has(sink)) {
      const u = queue.shift()!;
      for (const st of out.get(u)!) {
        if (reached.has(st.to) || residual(st) <= 0) continue;
        reached.add(st.to);
        parent.set(st.to, { ...st, from: u });
        queue.push(st.to);
        if (st.to !== sink) t.node.set(st.to, 'visited');
      }
    }
    if (!reached.has(sink)) break;
    // rebuild path
    const steps: (Step & { from: string })[] = [];
    let v = sink;
    while (v !== s) {
      const p = parent.get(v)!;
      steps.unshift(p);
      v = p.from;
    }
    const b = Math.min(...steps.map(residual));
    const nodes = [s, ...steps.map((x) => x.to)];
    pathItems = steps.map((x, i) => ({
      id: `${round}-${i}`,
      value: `${x.from}${x.forward ? '→' : '⇠'}${x.to}`,
      caption: String(residual(x)),
      state: residual(x) === b ? 'swap' : 'frontier',
    }));
    paint();
    t.hot(
      nodes.map((n) => [n, 'active'] as [string, VisualState]),
      steps.map((x) => [x.edge, 'path'] as [string, VisualState]),
    );
    const parts = steps
      .map((x) => `${x.from}${x.forward ? '→' : '⇠'}${x.to}:${residual(x)}`)
      .join(', ');
    t.snap(
      `BFS found the augmenting path ${nodes.join(' → ')} (${steps.length} pipes). Spare capacity along it: ${parts}${steps.some((x) => !x.forward) ? ' (⇠ means cancelling flow already sent the other way)' : ''}.`,
      1,
      { round, path: nodes.join('→') },
    );
    t.hot(
      nodes.map((n) => [n, 'active'] as [string, VisualState]),
      steps.map((x) => [x.edge, 'path'] as [string, VisualState]),
    );
    t.snap(
      `The bottleneck is the smallest spare capacity: min(${steps.map(residual).join(', ')}) = ${b}. That is the most we can push along this path.`,
      2,
      {
        round,
        bottleneck: b,
      },
    );
    for (const x of steps) flow.set(x.edge, flow.get(x.edge)! + (x.forward ? b : -b));
    total += b;
    augments.push(`+${b} via ${nodes.join('')}`);
    paint();
    t.hot(
      [],
      steps.map((x) => [x.edge, 'found'] as [string, VisualState]),
    );
    t.snap(
      `Push ${b} unit${b === 1 ? '' : 's'}: every pipe on the path gains ${b} (backward steps give ${b} back). Total flow = ${total - b} + ${b} = ${total}.`,
      5,
      {
        round,
        bottleneck: b,
        maxFlow: total,
      },
    );
  }
  // min cut
  const cut = g.edges.filter((e) => reached.has(e.from) && !reached.has(e.to));
  const cutCap = cut.reduce((a, e) => a + cap.get(e.id)!, 0);
  paint();
  t.node.clear();
  for (const v of g.ids) t.node.set(v, reached.has(v) ? 'visited' : 'muted');
  for (const e of cut) t.edge.set(e.id, 'removed');
  pathItems = cut.map((e) => ({
    id: `cut-${e.id}`,
    value: `${e.from}→${e.to}`,
    caption: String(cap.get(e.id)),
    state: 'removed',
  }));
  t.snap(
    `BFS can no longer reach ${sink}: every route has a full pipe. Maximum flow = ${total}. The blue vertices are those still reachable from ${s}.`,
    6,
    { maxFlow: total },
  );
  t.result = `Max flow ${total} = min cut ${cutCap}`;
  t.snap(
    `Min cut: the red pipes ${cut.map((e) => `${e.from}→${e.to}`).join(', ')} go from the reached side to the rest. Their capacities ${cut.map((e) => cap.get(e.id)).join(' + ')} = ${cutCap} = max flow – the max-flow min-cut theorem.`,
    7,
    { maxFlow: total, minCut: cutCap },
  );
  return { value: total, cut: cut.map((e) => `${e.from}→${e.to}`) };
}
