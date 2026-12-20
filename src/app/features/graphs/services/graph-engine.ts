import { Injectable } from '@angular/core';
import { GraphPreset } from '../../../data/mocks/graphs';
import { AlgorithmInfo, Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  ChipsView,
  DsItem,
  DsView,
  GraphAlgorithmId,
  GraphState,
  MatrixView,
  TableRow,
} from '../models/graph';
import {
  ADVANCED_INFO,
  ADVANCED_INTRO,
  AdvancedAlgorithmId,
  GROUP_STATES,
  articulation,
  bipartite,
  connectedComponents,
  cycleDetection,
  floydWarshall,
  kosaraju,
  maxFlow,
} from './graph-engine-advanced';
import {
  MORE_INFO,
  MORE_INTRO,
  bipartiteMatching,
  eulerPath,
  tarjanScc,
  zeroOneBfs,
} from './graph-engine-more';

type Vars = Record<string, VarValue>;

export const edgeId = (index: number): string => `e${index}`;
export const fmt = (n: number | undefined): string =>
  n === undefined || n === Infinity ? '∞' : String(n);

const INFO: Record<GraphAlgorithmId, AlgorithmInfo> = {
  ...ADVANCED_INFO,
  ...MORE_INFO,
  bfs: {
    id: 'bfs',
    name: 'Breadth-First Search',
    pseudocode: [
      'queue ← [s]; dist[s] ← 0',
      'while queue is not empty',
      '  u ← queue.dequeue()',
      '  for each neighbour v of u',
      '    if v was already discovered: skip',
      '    dist[v] ← dist[u] + 1; parent[v] ← u',
      '    queue.enqueue(v)',
      'done – every reachable vertex has its hop distance',
    ],
  },
  dfs: {
    id: 'dfs',
    name: 'Depth-First Search',
    pseudocode: [
      'stack ← [s]',
      'while stack is not empty',
      '  u ← stack.pop()',
      '  if u is visited: continue',
      '  visit u; mark tree edge parent[u] → u',
      '  for each neighbour v of u (reverse order)',
      '    if v not visited: parent[v] ← u; stack.push(v)',
      'done – DFS tree complete',
    ],
  },
  dijkstra: {
    id: 'dijkstra',
    name: "Dijkstra's Algorithm",
    pseudocode: [
      'dist[*] ← ∞; dist[s] ← 0; pq ← {(0, s)}',
      'while pq is not empty',
      '  (d, u) ← pq.extractMin()',
      '  if d > dist[u]: continue      ▸ stale entry',
      '  for each edge (u, v, w)',
      '    if dist[u] + w < dist[v]',
      '      dist[v] ← dist[u] + w; parent[v] ← u; pq.insert(v)',
      'done – dist[] holds shortest distances',
    ],
  },
  'bellman-ford': {
    id: 'bellman-ford',
    name: 'Bellman-Ford',
    pseudocode: [
      'dist[*] ← ∞; dist[s] ← 0',
      'repeat V − 1 times',
      '  for each edge (u, v, w)',
      '    if dist[u] + w < dist[v]',
      '      dist[v] ← dist[u] + w; parent[v] ← u',
      'for each edge (u, v, w)       ▸ extra check pass',
      '  if dist[u] + w < dist[v]: negative cycle!',
      'done',
    ],
  },
  prim: {
    id: 'prim',
    name: "Prim's MST",
    pseudocode: [
      'key[*] ← ∞; key[s] ← 0; pq ← {(0, s)}',
      'while pq is not empty',
      '  (k, u) ← pq.extractMin()',
      '  if u ∈ MST: continue',
      '  add u (and edge parent[u]–u) to the MST',
      '  for each edge (u, v, w) with v ∉ MST',
      '    if w < key[v]: key[v] ← w; parent[v] ← u; pq.insert(v)',
      'done – MST complete',
    ],
  },
  kruskal: {
    id: 'kruskal',
    name: "Kruskal's MST",
    pseudocode: [
      'sort edges by weight',
      'makeSet(v) for every vertex',
      'for each edge (u, v, w) in sorted order',
      '  if find(u) ≠ find(v)',
      '    union(u, v); add edge to MST',
      '  else skip – it would close a cycle',
      'stop when the MST has V − 1 edges',
    ],
  },
  'topological-sort': {
    id: 'topological-sort',
    name: "Topological Sort (Kahn's)",
    pseudocode: [
      'indeg[v] ← number of incoming edges',
      'queue ← every v with indeg[v] = 0',
      'while queue is not empty',
      '  u ← queue.dequeue(); order.push(u)',
      '  for each edge (u, v)',
      '    indeg[v] ← indeg[v] − 1',
      '    if indeg[v] = 0: queue.enqueue(v)',
      'if |order| < V: the graph has a cycle',
    ],
  },
};

const INTRO: Record<GraphAlgorithmId, (s: string, target: string | null) => string> = {
  ...ADVANCED_INTRO,
  ...MORE_INTRO,
  bfs: (s, t) =>
    `Goal: visit every vertex reachable from ${s}, nearest first${t ? `, and find the fewest-hops route to ${t}` : ''}. BFS uses a queue (first in, first out), so vertices 1 hop away are processed before vertices 2 hops away, and so on.`,
  dfs: (s, t) =>
    `Goal: explore from ${s} by going as deep as possible before backing up${t ? `, and see which route to ${t} it stumbles on` : ''}. DFS uses a stack (last in, first out): the most recently discovered vertex is explored next.`,
  dijkstra: (s, t) =>
    `Goal: the cheapest total weight from ${s} to every vertex${t ? ` – and the cheapest route to ${t}` : ''}. Dijkstra repeatedly finalises the closest unfinished vertex; with non-negative weights nothing discovered later can beat it.`,
  'bellman-ford': (s, t) =>
    `Goal: shortest distances from ${s}${t ? ` (and the route to ${t})` : ''} even with negative weights. A shortest path uses at most V − 1 edges, so relaxing every edge V − 1 times is enough; one extra pass reveals negative cycles.`,
  prim: (s) =>
    `Goal: connect all vertices using the smallest total edge weight (a minimum spanning tree). Prim grows one tree from ${s}, always adding the cheapest edge that reaches a new vertex.`,
  kruskal: () =>
    'Goal: a minimum spanning tree. Kruskal scans edges from cheapest to most expensive and keeps an edge only if it joins two different components – union-find answers that question instantly.',
  'topological-sort': () =>
    "Goal: list the vertices so that every edge points forward (u before v), like ordering courses by prerequisites. Kahn's algorithm keeps taking a vertex that has no remaining incoming edges.",
};

export interface Adj {
  readonly to: string;
  readonly w: number;
  readonly edge: string;
}

export interface Arc {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly w: number;
}

/** Adjacency view of a preset (neighbours sorted for deterministic runs). */
export class Graph {
  readonly ids: string[];
  readonly adj = new Map<string, Adj[]>();
  readonly edges: Arc[];

  constructor(readonly preset: GraphPreset) {
    this.ids = preset.nodes.map((n) => n.id);
    this.ids.forEach((id) => this.adj.set(id, []));
    this.edges = preset.edges.map((e, i) => ({
      id: edgeId(i),
      from: e.from,
      to: e.to,
      w: e.w ?? 1,
    }));
    for (const e of this.edges) {
      this.adj.get(e.from)?.push({ to: e.to, w: e.w, edge: e.id });
      if (!preset.directed) this.adj.get(e.to)?.push({ to: e.from, w: e.w, edge: e.id });
    }
    for (const list of this.adj.values()) list.sort((a, b) => a.to.localeCompare(b.to));
  }

  neighbours(u: string): Adj[] {
    return this.adj.get(u) ?? [];
  }

  /** Directed arcs (undirected edges contribute both directions). */
  arcs(): Arc[] {
    return this.preset.directed
      ? this.edges
      : this.edges.flatMap((e) => [e, { ...e, from: e.to, to: e.from }]);
  }

  arrow(): string {
    return this.preset.directed ? '→' : '–';
  }
}

/** Records graph frames; `hot` overlays last for exactly one frame. */
export class GraphTracer {
  readonly rec = new FrameRecorder<GraphState>();
  readonly node = new Map<string, VisualState>();
  readonly edge = new Map<string, VisualState>();
  readonly sub = new Map<string, string>();
  private hotNodes: [string, VisualState][] = [];
  private hotEdges: [string, VisualState][] = [];
  structure: () => DsView = () => ({ label: '', items: [] });
  chips: () => ChipsView | undefined = () => undefined;
  table: () => TableRow[] = () => [];
  columns: [string, string, string] = ['node', 'value', 'parent'];
  result: string | undefined;
  matrix: () => MatrixView | undefined = () => undefined;
  edgeLabels: () => Record<string, string> | undefined = () => undefined;
  reversed = false;

  hot(nodes: [string, VisualState][], edges: [string, VisualState][] = []): void {
    this.hotNodes = nodes;
    this.hotEdges = edges;
  }

  snap(note: string, line: number, vars: Vars = {}): void {
    const nodes: Record<string, VisualState> = Object.fromEntries(this.node);
    const edges: Record<string, VisualState> = Object.fromEntries(this.edge);
    for (const [k, v] of this.hotNodes) nodes[k] = v;
    for (const [k, v] of this.hotEdges) edges[k] = v;
    this.rec.add({
      state: {
        nodes,
        edges,
        subs: Object.fromEntries(this.sub),
        structure: this.structure(),
        chips: this.chips(),
        table: this.table(),
        columns: this.columns,
        result: this.result,
        matrix: this.matrix(),
        edgeLabels: this.edgeLabels(),
        reversed: this.reversed || undefined,
      },
      note,
      line,
      vars,
    });
    this.hotNodes = [];
    this.hotEdges = [];
  }
}

/** Pure frame generators for the graph algorithms. */
@Injectable({ providedIn: 'root' })
export class GraphEngine {
  info(id: GraphAlgorithmId): AlgorithmInfo {
    return INFO[id];
  }

  /**
   * @param start  source vertex (ignored by Kruskal / topological sort)
   * @param target optional destination – the final frames highlight the path to it
   */
  generate(
    id: GraphAlgorithmId,
    preset: GraphPreset,
    start: string = preset.start,
    target: string | null = null,
  ): Frame<GraphState>[] {
    const g = new Graph(preset);
    const s = g.ids.includes(start) ? start : g.ids[0];
    const goal = target && g.ids.includes(target) && target !== s ? target : null;
    const t = new GraphTracer();
    t.snap(INTRO[id](s, goal), -1, { vertices: g.ids.length, edges: g.edges.length });
    switch (id) {
      case 'bfs':
        this.finishPath(t, g, s, goal, this.bfs(t, g, s), 'fewest-hops path');
        break;
      case 'dfs':
        this.finishPath(
          t,
          g,
          s,
          goal,
          this.dfs(t, g, s),
          'path DFS happened to find (not necessarily the shortest)',
        );
        break;
      case 'dijkstra':
        this.finishPath(t, g, s, goal, this.dijkstra(t, g, s), 'cheapest path');
        break;
      case 'bellman-ford':
        this.finishPath(t, g, s, goal, this.bellmanFord(t, g, s), 'cheapest path');
        break;
      case 'prim':
        this.prim(t, g, s);
        break;
      case 'kruskal':
        this.kruskal(t, g);
        break;
      case 'topological-sort':
        this.topo(t, g);
        break;
      case 'zero-one-bfs':
        this.finishPath(t, g, s, goal, zeroOneBfs(t, g, s), 'cheapest path');
        break;
      case 'tarjan-scc':
        tarjanScc(t, g, GROUP_STATES);
        break;
      case 'euler-path':
        eulerPath(t, g);
        break;
      case 'bipartite-matching':
        bipartiteMatching(t, g);
        break;
      default:
        this.advanced(id, t, g, s, goal);
    }
    const frames = t.rec.frames();
    // The intro is recorded before an algorithm sets up its matrix / flow labels – show them from the start.
    const first = frames[1]?.state;
    if (first && (first.matrix || first.edgeLabels)) {
      frames[0] = {
        ...frames[0],
        state: { ...frames[0].state, matrix: first.matrix, edgeLabels: first.edgeLabels },
      };
    }
    return frames;
  }

  private advanced(
    id: AdvancedAlgorithmId,
    t: GraphTracer,
    g: Graph,
    s: string,
    goal: string | null,
  ): void {
    switch (id) {
      case 'connected-components':
        connectedComponents(t, g);
        break;
      case 'cycle-detection':
        cycleDetection(t, g);
        break;
      case 'bipartite':
        bipartite(t, g);
        break;
      case 'floyd-warshall':
        floydWarshall(t, g);
        break;
      case 'scc':
        kosaraju(t, g);
        break;
      case 'articulation':
        articulation(t, g);
        break;
      case 'max-flow':
        maxFlow(
          t,
          g,
          s,
          goal ??
            (g.preset.sink && g.preset.sink !== s
              ? g.preset.sink
              : g.ids.filter((v) => v !== s).at(-1)!),
        );
        break;
    }
  }

  // ── traversals ────────────────────────────────────────────────────

  private bfs(t: GraphTracer, g: Graph, s: string): Map<string, string> {
    const dist = new Map<string, number>([[s, 0]]);
    const parent = new Map<string, string>();
    const order: string[] = [];
    let seq = 0;
    let queue: DsItem[] = [{ id: `${s}#${seq++}`, value: s, caption: 'd=0' }];
    t.columns = ['node', 'dist', 'parent'];
    t.structure = () => ({
      label: 'Queue (front → back)',
      items: queue.map((q, i) => ({ ...q, state: i === 0 ? 'active' : 'frontier' })),
    });
    t.chips = () => ({ label: 'Visit order', chips: order });
    t.table = () =>
      g.ids.map((v) => ({
        node: v,
        value: fmt(dist.get(v)),
        parent: parent.get(v) ?? '–',
        state: order.includes(v) ? 'visited' : dist.has(v) ? 'frontier' : undefined,
      }));
    t.node.set(s, 'frontier');
    t.sub.set(s, 'd=0');
    t.snap(`Start BFS at ${s}: dist[${s}] = 0, enqueue ${s}.`, 0, { s, queue: 1 });
    while (queue.length) {
      const u = queue[0].value;
      queue = queue.slice(1);
      order.push(u);
      t.node.set(u, 'active');
      t.snap(
        `Take ${u} from the front of the queue – it is ${dist.get(u)} hop(s) from the start – and look at each of its neighbours.`,
        2,
        { u, 'dist[u]': dist.get(u)!, queue: queue.length },
      );
      for (const { to: v, edge } of g.neighbours(u)) {
        if (dist.has(v)) {
          t.hot([[v, 'compare']], [[edge, 'compare']]);
          t.snap(
            `Look along ${u} ${g.arrow()} ${v}: ${v} was already discovered (queued or finished). BFS reaches every vertex first by its shortest hop count, so seeing it again cannot help – skip.`,
            4,
            { u, v },
          );
          continue;
        }
        const d = dist.get(u)! + 1;
        dist.set(v, d);
        parent.set(v, u);
        queue = [...queue, { id: `${v}#${seq++}`, value: v, caption: `d=${d}` }];
        t.node.set(v, 'frontier');
        t.edge.set(edge, 'path');
        t.sub.set(v, `d=${d}`);
        t.snap(
          `${v} is new! It is one hop further than ${u}: dist[${v}] = dist[${u}] + 1 = ${d - 1} + 1 = ${d}. Remember ${u} as its parent and add ${v} to the back of the queue.`,
          6,
          {
            u,
            v,
            'dist[v]': `${dist.get(u)} + 1 = ${d}`,
            queue: queue.length,
          },
        );
      }
      t.node.set(u, 'visited');
    }
    t.result = `Visited ${order.length} of ${g.ids.length} vertices: ${order.join(' → ')}`;
    t.snap(
      `BFS is done – the queue is empty. Visit order: ${order.join(' → ')}. Each d= label is the fewest number of edges from ${s}; the highlighted edges form a shortest-hop tree.`,
      7,
      { visited: order.length },
    );
    return parent;
  }

  private dfs(t: GraphTracer, g: Graph, s: string): Map<string, string> {
    interface StackItem extends DsItem {
      readonly from?: string;
      readonly via?: string;
    }
    const visited = new Set<string>();
    const parent = new Map<string, string>();
    const order: string[] = [];
    let seq = 0;
    let stack: StackItem[] = [{ id: `${s}#${seq++}`, value: s }];
    t.columns = ['node', 'order', 'parent'];
    t.structure = () => ({
      label: 'Stack (bottom → top)',
      items: stack.map((it, i) => ({
        id: it.id,
        value: it.value,
        state: i === stack.length - 1 ? 'active' : 'frontier',
      })),
    });
    t.chips = () => ({ label: 'Visit order', chips: order });
    t.table = () =>
      g.ids.map((v) => ({
        node: v,
        value: visited.has(v) ? `#${order.indexOf(v) + 1}` : '–',
        parent: parent.get(v) ?? '–',
        state: visited.has(v) ? 'visited' : undefined,
      }));
    t.node.set(s, 'frontier');
    t.snap(`Start DFS at ${s}: push ${s} on the stack.`, 0, { s, stack: 1 });
    while (stack.length) {
      const top = stack[stack.length - 1];
      stack = stack.slice(0, -1);
      const u = top.value;
      if (visited.has(u)) {
        t.hot([[u, 'compare']]);
        t.snap(`Pop ${u} – already visited, continue.`, 3, { u, stack: stack.length });
        continue;
      }
      visited.add(u);
      order.push(u);
      if (top.from) parent.set(u, top.from);
      if (top.via) t.edge.set(top.via, 'path');
      t.node.set(u, 'active');
      t.sub.set(u, `#${order.length}`);
      t.snap(
        `Pop ${u} and visit it (#${order.length})${top.from ? ` via ${top.from} ${g.arrow()} ${u}` : ''}.`,
        4,
        {
          u,
          depth: order.length,
          stack: stack.length,
        },
      );
      const pushed: string[] = [];
      for (const { to: v, edge } of [...g.neighbours(u)].reverse()) {
        if (visited.has(v)) continue;
        stack = [...stack, { id: `${v}#${seq++}`, value: v, from: u, via: edge }];
        pushed.push(v);
        t.node.set(v, 'frontier');
      }
      t.snap(
        pushed.length
          ? `Push unvisited neighbours of ${u}: ${[...pushed].reverse().join(', ')} (smallest ends on top).`
          : `${u} has no unvisited neighbours – backtrack.`,
        6,
        { u, pushed: pushed.length, stack: stack.length },
      );
      t.node.set(u, 'visited');
    }
    for (const v of g.ids) if (!visited.has(v)) t.node.set(v, 'muted');
    t.result = `DFS order: ${order.join(' → ')}`;
    t.snap(
      `DFS is done – the stack is empty. Visit order: ${order.join(' → ')}. The highlighted edges form the DFS tree: each vertex hangs under the vertex that discovered it.`,
      7,
      { visited: order.length },
    );
    return parent;
  }

  // ── shortest paths ────────────────────────────────────────────────

  private dijkstra(t: GraphTracer, g: Graph, s: string): Map<string, string> {
    const dist = new Map<string, number>(g.ids.map((v) => [v, Infinity]));
    const parent = new Map<string, string>();
    const parentEdge = new Map<string, string>();
    const done = new Set<string>();
    let seq = 0;
    let pq: { id: string; node: string; d: number }[] = [{ id: `${s}#${seq++}`, node: s, d: 0 }];
    dist.set(s, 0);
    t.columns = ['node', 'dist', 'parent'];
    t.structure = () => ({
      label: 'Priority queue (min dist first)',
      items: [...pq]
        .sort((a, b) => a.d - b.d)
        .map((e, i) => ({
          id: e.id,
          value: e.node,
          caption: String(e.d),
          state: i === 0 ? 'active' : 'frontier',
        })),
    });
    t.chips = () => ({ label: 'Finalized', chips: [...done] });
    t.table = () =>
      g.ids.map((v) => ({
        node: v,
        value: fmt(dist.get(v)),
        parent: parent.get(v) ?? '–',
        state: done.has(v) ? 'visited' : dist.get(v)! < Infinity ? 'frontier' : undefined,
      }));
    g.ids.forEach((v) => t.sub.set(v, v === s ? 'd=0' : 'd=∞'));
    t.node.set(s, 'frontier');
    t.snap(`Initialise: dist[${s}] = 0, all other distances ∞.`, 0, { s });
    while (pq.length) {
      let best = 0;
      pq.forEach((e, i) => (e.d < pq[best].d ? (best = i) : 0));
      const { node: u, d } = pq[best];
      pq = pq.filter((_, i) => i !== best);
      if (d > dist.get(u)! || done.has(u)) {
        t.hot([[u, 'compare']]);
        t.snap(`Extract (${d}, ${u}) – stale entry, dist[${u}] is already ${dist.get(u)}.`, 3, {
          u,
          d,
          'dist[u]': dist.get(u)!,
        });
        continue;
      }
      done.add(u);
      t.node.set(u, 'active');
      const pe = parentEdge.get(u);
      if (pe) t.edge.set(pe, 'path');
      t.snap(
        `${u} has the smallest tentative distance (${d}) in the queue. With non-negative weights no other route can be cheaper, so dist[${u}] = ${d} is now final.`,
        2,
        { u, 'dist[u]': d, pq: pq.length },
      );
      for (const { to: v, w, edge } of g.neighbours(u)) {
        if (done.has(v)) continue;
        const alt = d + w;
        const dv = dist.get(v)!;
        const better = alt < dv;
        t.hot([[v, 'compare']], [[edge, 'compare']]);
        t.snap(
          `Try edge ${u} ${g.arrow()} ${v} (weight ${w}): going through ${u} costs dist[${u}] + w = ${d} + ${w} = ${alt}. ` +
            (better
              ? `That beats the best known cost for ${v} (${fmt(dv)}), so we update it – this is called relaxing the edge.`
              : `That is not better than the best known cost for ${v} (${fmt(dv)}), so keep the old value.`),
          5,
          { u, v, w, 'dist[u] + w': `${d} + ${w} = ${alt}`, 'dist[v]': fmt(dv), relax: better },
        );
        if (!better) continue;
        dist.set(v, alt);
        parent.set(v, u);
        const old = parentEdge.get(v);
        if (old) t.edge.delete(old);
        parentEdge.set(v, edge);
        t.edge.set(edge, 'frontier');
        t.node.set(v, 'frontier');
        t.sub.set(v, `d=${alt}`);
        pq = [...pq, { id: `${v}#${seq++}`, node: v, d: alt }];
        t.snap(
          `Update dist[${v}] = ${alt} and remember ${u} as the parent of ${v} (so the path can be rebuilt later). Push (${alt}, ${v}) into the priority queue.`,
          6,
          { v, 'dist[v]': alt, 'parent[v]': u },
        );
      }
      t.node.set(u, 'visited');
    }
    for (const v of g.ids) if (!done.has(v)) t.node.set(v, 'muted');
    t.result = g.ids.map((v) => `${v}=${fmt(dist.get(v))}`).join(', ');
    t.snap(
      `The priority queue is empty, so every distance is final. Shortest distances from ${s}: ${t.result} (∞ = unreachable).`,
      7,
      { reached: done.size },
    );
    return parent;
  }

  private bellmanFord(t: GraphTracer, g: Graph, s: string): Map<string, string> | null {
    const dist = new Map<string, number>(g.ids.map((v) => [v, Infinity]));
    const parent = new Map<string, string>();
    const parentEdge = new Map<string, string>();
    const arcs = g.arcs();
    let current = -1;
    const status = new Map<number, VisualState>();
    dist.set(s, 0);
    t.columns = ['node', 'dist', 'parent'];
    t.structure = () => ({
      label: 'Edge list (relaxed in order)',
      items: arcs.map((a, i) => ({
        id: `a${i}`,
        value: `${a.from}${a.to}`,
        caption: String(a.w),
        state: i === current ? 'active' : status.get(i),
      })),
    });
    t.table = () =>
      g.ids.map((v) => ({ node: v, value: fmt(dist.get(v)), parent: parent.get(v) ?? '–' }));
    g.ids.forEach((v) => t.sub.set(v, v === s ? 'd=0' : 'd=∞'));
    t.node.set(s, 'active');
    t.snap(
      `Initialise: dist[${s}] = 0, everything else ∞. We will relax all ${arcs.length} edges up to ${g.ids.length - 1} times.`,
      0,
      { s, V: g.ids.length, E: arcs.length },
    );

    for (let round = 1; round < g.ids.length; round++) {
      let changed = false;
      status.clear();
      t.snap(`Round ${round} of ${g.ids.length - 1}.`, 1, { round });
      for (let i = 0; i < arcs.length; i++) {
        const { from: u, to: v, w, id } = arcs[i];
        current = i;
        const du = dist.get(u)!;
        const dv = dist.get(v)!;
        if (du === Infinity) {
          t.hot([[u, 'muted']], [[id, 'compare']]);
          t.snap(`Edge ${u}→${v}: dist[${u}] = ∞, nothing to relax.`, 3, {
            round,
            u,
            v,
            w,
            'dist[u]': '∞',
          });
          continue;
        }
        const alt = du + w;
        const better = alt < dv;
        t.hot(
          [
            [u, 'active'],
            [v, 'compare'],
          ],
          [[id, 'compare']],
        );
        t.snap(
          `Edge ${u}→${v} (weight ${w}): dist[${u}] + w = ${du} + ${w} = ${alt}, current dist[${v}] = ${fmt(dv)}. ${better ? 'Shorter → update it.' : 'Not shorter → keep it.'}`,
          3,
          {
            round,
            u,
            v,
            w,
            'dist[u] + w': `${du} + ${w} = ${alt}`,
            'dist[v]': fmt(dv),
            relax: better,
          },
        );
        if (!better) continue;
        changed = true;
        status.set(i, 'found');
        dist.set(v, alt);
        parent.set(v, u);
        const old = parentEdge.get(v);
        if (old && old !== id) t.edge.delete(old);
        parentEdge.set(v, id);
        t.edge.set(id, 'path');
        t.node.set(v, 'visited');
        t.sub.set(v, `d=${alt}`);
        t.snap(`dist[${v}] ← ${alt}, parent[${v}] ← ${u}.`, 4, { round, v, 'dist[v]': alt });
      }
      current = -1;
      if (!changed) {
        t.snap(`No distance changed in round ${round} – we can stop early.`, 1, {
          round,
          changed: false,
        });
        break;
      }
    }

    status.clear();
    t.snap('Check pass: if any edge can still be relaxed, a negative cycle exists.', 5);
    for (let i = 0; i < arcs.length; i++) {
      const { from: u, to: v, w, id } = arcs[i];
      const du = dist.get(u)!;
      current = i;
      if (du !== Infinity && du + w < dist.get(v)!) {
        status.set(i, 'removed');
        current = -1;
        t.edge.set(id, 'removed');
        t.node.set(u, 'removed');
        t.node.set(v, 'removed');
        t.result = `Negative cycle detected via ${u}→${v}`;
        t.snap(
          `${du} + ${w} = ${du + w} < ${dist.get(v)} – edge ${u}→${v} still relaxes: negative cycle!`,
          6,
          {
            u,
            v,
            'dist[u] + w': du + w,
            'dist[v]': dist.get(v)!,
            negativeCycle: true,
          },
        );
        return null;
      }
    }
    current = -1;
    t.result = g.ids.map((v) => `${v}=${fmt(dist.get(v))}`).join(', ');
    t.snap(
      `No edge can be improved any more, so there is no negative cycle and the distances are final: ${t.result}.`,
      7,
      { negativeCycle: false },
    );
    return parent;
  }

  /** Highlights the path start → target using the parent pointers. */
  private finishPath(
    t: GraphTracer,
    g: Graph,
    s: string,
    target: string | null,
    parent: Map<string, string> | null,
    kind: string,
  ): void {
    if (!target || !parent) return;
    const path = [target];
    let c = target;
    while (c !== s && path.length <= g.ids.length) {
      const p = parent.get(c);
      if (!p) {
        t.node.set(target, 'removed');
        t.result = `${target} is unreachable from ${s}`;
        t.snap(`${target} was never reached from ${s}, so there is no path between them.`, -1, {
          target,
          reachable: false,
        });
        return;
      }
      path.unshift(p);
      c = p;
    }
    for (const [k, v] of t.edge) if (v === 'path') t.edge.set(k, 'visited');
    let cost = 0;
    for (let i = 0; i + 1 < path.length; i++) {
      const adj = g.neighbours(path[i]).find((a) => a.to === path[i + 1]);
      if (adj) {
        t.edge.set(adj.edge, 'found');
        cost += adj.w;
      }
    }
    path.forEach((v) => t.node.set(v, 'found'));
    t.result = `Path ${path.join(' → ')} · ${path.length - 1} edges · cost ${cost}`;
    t.snap(
      `Follow the parent pointers back from ${target} to ${s} to rebuild the ${kind}: ${path.join(' → ')} (${path.length - 1} edges, total weight ${cost}).`,
      -1,
      { path: path.join('→'), edges: path.length - 1, cost },
    );
  }

  // ── minimum spanning trees ───────────────────────────────────────

  private prim(t: GraphTracer, g: Graph, s: string): void {
    const key = new Map<string, number>(g.ids.map((v) => [v, Infinity]));
    const parent = new Map<string, string>();
    const candidate = new Map<string, string>();
    const inMst = new Set<string>();
    const mstEdges: string[] = [];
    let total = 0;
    let seq = 0;
    let pq: { id: string; node: string; k: number }[] = [{ id: `${s}#${seq++}`, node: s, k: 0 }];
    key.set(s, 0);
    t.columns = ['node', 'key', 'parent'];
    t.structure = () => ({
      label: 'Priority queue (min key first)',
      items: [...pq]
        .sort((a, b) => a.k - b.k)
        .map((e, i) => ({
          id: e.id,
          value: e.node,
          caption: String(e.k),
          state: i === 0 ? 'active' : 'frontier',
        })),
    });
    t.chips = () => ({ label: `MST edges · total ${total}`, chips: mstEdges });
    t.table = () =>
      g.ids.map((v) => ({
        node: v,
        value: fmt(key.get(v)),
        parent: parent.get(v) ?? '–',
        state: inMst.has(v) ? 'visited' : undefined,
      }));
    g.ids.forEach((v) => t.sub.set(v, v === s ? 'k=0' : 'k=∞'));
    t.node.set(s, 'frontier');
    t.snap(`Start Prim from ${s}: key[${s}] = 0.`, 0, { s });
    while (pq.length) {
      let best = 0;
      pq.forEach((e, i) => (e.k < pq[best].k ? (best = i) : 0));
      const { node: u, k } = pq[best];
      pq = pq.filter((_, i) => i !== best);
      if (inMst.has(u)) {
        t.hot([[u, 'compare']]);
        t.snap(`Extract (${k}, ${u}) – ${u} is already in the MST, skip.`, 3, { u });
        continue;
      }
      inMst.add(u);
      t.node.set(u, 'active');
      const ce = candidate.get(u);
      if (ce) {
        t.edge.set(ce, 'path');
        total += k;
        mstEdges.push(`${parent.get(u)}–${u} (${k})`);
      }
      t.snap(
        ce
          ? `Add ${u} via edge ${parent.get(u)}–${u} (w=${k}). MST weight = ${total}.`
          : `Add start vertex ${u} to the MST.`,
        4,
        { u, key: k, total },
      );
      for (const { to: v, w, edge } of g.neighbours(u)) {
        if (inMst.has(v)) continue;
        const kv = key.get(v)!;
        const better = w < kv;
        t.hot([[v, 'compare']], [[edge, 'compare']]);
        t.snap(
          `Edge ${u}–${v} (weight ${w}) would connect ${v} to the tree. ${better ? `It is cheaper than ${v}'s best connection so far (${fmt(kv)}) → key[${v}] = ${w}.` : `${v} already has a connection costing ${fmt(kv)} – keep that.`}`,
          6,
          {
            u,
            v,
            w,
            'key[v]': fmt(kv),
            update: better,
          },
        );
        if (!better) continue;
        key.set(v, w);
        parent.set(v, u);
        const old = candidate.get(v);
        if (old) t.edge.delete(old);
        candidate.set(v, edge);
        t.edge.set(edge, 'frontier');
        t.node.set(v, 'frontier');
        t.sub.set(v, `k=${w}`);
        pq = [...pq, { id: `${v}#${seq++}`, node: v, k: w }];
      }
      t.node.set(u, 'visited');
    }
    for (const e of g.edges) if (t.edge.get(e.id) !== 'path') t.edge.set(e.id, 'muted');
    t.result = `MST weight ${total} with ${mstEdges.length} edges`;
    t.snap(`MST complete: total weight ${total}.`, 7, { total, edges: mstEdges.length });
  }

  private kruskal(t: GraphTracer, g: Graph): void {
    const sorted = [...g.edges].sort(
      (a, b) => a.w - b.w || a.id.localeCompare(b.id, undefined, { numeric: true }),
    );
    const uf = new Map<string, string>(g.ids.map((v) => [v, v]));
    const rank = new Map<string, number>(g.ids.map((v) => [v, 0]));
    const find = (x: string): string => {
      let r = x;
      while (uf.get(r) !== r) r = uf.get(r)!;
      let c = x;
      while (uf.get(c) !== r) {
        const n = uf.get(c)!;
        uf.set(c, r);
        c = n;
      }
      return r;
    };
    const status = new Map<string, VisualState>();
    let current = '';
    let total = 0;
    let taken = 0;
    const sets = () => {
      const groups = new Map<string, string[]>();
      for (const v of g.ids) {
        const r = find(v);
        groups.set(r, [...(groups.get(r) ?? []), v]);
      }
      return [...groups.values()].map((m) => `{${m.join(',')}}`);
    };
    const refreshSubs = () => g.ids.forEach((v) => t.sub.set(v, `set ${find(v)}`));
    t.columns = ['node', 'root', 'rank'];
    t.structure = () => ({
      label: 'Edges sorted by weight',
      items: sorted.map((e) => ({
        id: e.id,
        value: `${e.from}${e.to}`,
        caption: String(e.w),
        state: e.id === current ? 'active' : status.get(e.id),
      })),
    });
    t.chips = () => ({ label: `Disjoint sets · MST weight ${total}`, chips: sets() });
    t.table = () => g.ids.map((v) => ({ node: v, value: find(v), parent: String(rank.get(v)) }));
    refreshSubs();
    t.snap(`Sort the ${sorted.length} edges by weight and put every vertex in its own set.`, 0, {
      E: sorted.length,
      V: g.ids.length,
    });
    for (const e of sorted) {
      if (taken === g.ids.length - 1) break;
      current = e.id;
      const ru = find(e.from);
      const rv = find(e.to);
      t.hot(
        [
          [e.from, 'compare'],
          [e.to, 'compare'],
        ],
        [[e.id, 'compare']],
      );
      t.snap(
        `Edge ${e.from}–${e.to} (w=${e.w}): find(${e.from}) = ${ru}, find(${e.to}) = ${rv}.`,
        3,
        {
          edge: `${e.from}–${e.to}`,
          w: e.w,
          'find(u)': ru,
          'find(v)': rv,
        },
      );
      if (ru === rv) {
        status.set(e.id, 'removed');
        t.edge.set(e.id, 'removed');
        t.snap(`Same set ${ru} – adding ${e.from}–${e.to} would form a cycle. Skip.`, 5, {
          edge: `${e.from}–${e.to}`,
          skipped: true,
        });
        t.edge.set(e.id, 'muted');
        continue;
      }
      const [hi, lo] = rank.get(ru)! >= rank.get(rv)! ? [ru, rv] : [rv, ru];
      uf.set(lo, hi);
      if (rank.get(ru) === rank.get(rv)) rank.set(hi, rank.get(hi)! + 1);
      total += e.w;
      taken++;
      status.set(e.id, 'found');
      t.edge.set(e.id, 'path');
      t.node.set(e.from, 'visited');
      t.node.set(e.to, 'visited');
      refreshSubs();
      t.snap(
        `Union ${ru} and ${rv} (root ${hi}); take edge ${e.from}–${e.to}. MST weight = ${total}.`,
        4,
        {
          edge: `${e.from}–${e.to}`,
          total,
          mstEdges: taken,
        },
      );
    }
    current = '';
    for (const e of g.edges) if (t.edge.get(e.id) !== 'path') t.edge.set(e.id, 'muted');
    t.result = `MST weight ${total} with ${taken} edges`;
    t.snap(
      taken === g.ids.length - 1
        ? `MST has V − 1 = ${taken} edges, total weight ${total}.`
        : `Graph is disconnected: minimum spanning forest of weight ${total}.`,
      6,
      { total, edges: taken },
    );
  }

  // ── DAG ordering ─────────────────────────────────────────────────

  private topo(t: GraphTracer, g: Graph): void {
    const indeg = new Map<string, number>(g.ids.map((v) => [v, 0]));
    for (const e of g.arcs()) indeg.set(e.to, indeg.get(e.to)! + 1);
    const order: string[] = [];
    let seq = 0;
    let queue: DsItem[] = [];
    t.columns = ['node', 'in-degree', 'position'];
    t.structure = () => ({
      label: 'Queue of in-degree 0 vertices',
      items: queue.map((q, i) => ({ ...q, state: i === 0 ? 'active' : 'frontier' })),
    });
    t.chips = () => ({ label: 'Topological order', chips: order });
    t.table = () =>
      g.ids.map((v) => ({
        node: v,
        value: String(indeg.get(v)),
        parent: order.includes(v) ? `#${order.indexOf(v) + 1}` : '–',
        state: order.includes(v) ? 'visited' : undefined,
      }));
    g.ids.forEach((v) => t.sub.set(v, `in=${indeg.get(v)}`));
    t.snap('Count incoming edges for every vertex.', 0, { V: g.ids.length, E: g.edges.length });
    for (const v of g.ids) {
      if (indeg.get(v) === 0) {
        queue = [...queue, { id: `${v}#${seq++}`, value: v }];
        t.node.set(v, 'frontier');
      }
    }
    t.snap(
      `Vertices with no prerequisites: ${queue.map((q) => q.value).join(', ') || 'none'} → enqueue.`,
      1,
      { queue: queue.length },
    );
    while (queue.length) {
      const u = queue[0].value;
      queue = queue.slice(1);
      order.push(u);
      t.node.set(u, 'active');
      t.sub.set(u, `#${order.length}`);
      t.snap(`Dequeue ${u} and append it to the order (position ${order.length}).`, 3, {
        u,
        position: order.length,
      });
      for (const { to: v, edge } of g.neighbours(u)) {
        indeg.set(v, indeg.get(v)! - 1);
        t.sub.set(v, `in=${indeg.get(v)}`);
        t.hot([[v, 'compare']], [[edge, 'compare']]);
        t.snap(
          `Remove edge ${u}→${v}: indeg[${v}] = ${indeg.get(v)! + 1} − 1 = ${indeg.get(v)}.`,
          5,
          { u, v, 'indeg[v]': indeg.get(v)! },
        );
        t.edge.set(edge, 'muted');
        if (indeg.get(v) === 0) {
          queue = [...queue, { id: `${v}#${seq++}`, value: v }];
          t.node.set(v, 'frontier');
          t.snap(`indeg[${v}] reached 0 → enqueue ${v}.`, 6, { v });
        }
      }
      t.node.set(u, 'visited');
    }
    if (order.length < g.ids.length) {
      const stuck = g.ids.filter((v) => !order.includes(v));
      stuck.forEach((v) => t.node.set(v, 'removed'));
      t.result = `Cycle detected – ${stuck.join(', ')} can never reach in-degree 0`;
      t.snap(
        `Only ${order.length} of ${g.ids.length} vertices ordered: the graph has a cycle through ${stuck.join(', ')}.`,
        7,
        {
          ordered: order.length,
          cycle: true,
        },
      );
      return;
    }
    t.result = `Order: ${order.join(' → ')}`;
    t.snap(`Topological order found: ${order.join(' → ')}.`, 7, {
      ordered: order.length,
      cycle: false,
    });
  }
}
