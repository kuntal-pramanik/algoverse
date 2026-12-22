import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  SceneTracer,
  cellsPanel,
  graphPanel,
  matrixPanel,
  plural,
} from '../../../ui/scene-view/scene';
import { letters, num, parseEdgeList, ringPlaces, term } from './edge-list';

const CODE = [
  'add a new vertex q with an edge of weight 0 to every vertex',
  'h(v) = shortest distance q → v (Bellman-Ford: works with negative edges)',
  'one more pass still improves something? → negative cycle, stop',
  "reweight every edge: w'(u, v) = w(u, v) + h(u) − h(v)  (now ≥ 0)",
  'for every vertex u: Dijkstra from u with the weights w′',
  "  d(u, v) = d'(u, v) − h(u) + h(v)",
  'every path u → v changes by the same h(u) − h(v), so shortest paths stay shortest',
];

const Q = 'q';

export interface WeightedEdge {
  readonly from: string;
  readonly to: string;
  readonly w: number;
}

/** All-pairs distances by Floyd-Warshall (for checks); `null` when a negative cycle exists. */
export function floydWarshall(
  names: readonly string[],
  edges: readonly WeightedEdge[],
): number[][] | null {
  const ix = new Map(names.map((v, i) => [v, i]));
  const d = names.map((_, i) => names.map((__, j) => (i === j ? 0 : Infinity)));
  for (const e of edges) {
    const [a, b] = [ix.get(e.from)!, ix.get(e.to)!];
    d[a][b] = Math.min(d[a][b], e.w);
  }
  for (let k = 0; k < names.length; k++)
    for (let i = 0; i < names.length; i++)
      for (let j = 0; j < names.length; j++)
        if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
  return d.some((row, i) => row[i] < 0) ? null : d;
}

export function readWeightedGraph(text: string | undefined): {
  names: readonly string[];
  edges: WeightedEdge[];
} {
  const list = parseEdgeList(text, {
    directed: true,
    example: 'A>B 3, B>C -2',
    numbers: [{ name: 'weight', lo: -99, hi: 99 }],
    maxEdges: 16,
    maxNodes: 7,
  });
  return {
    names: list.names,
    edges: list.edges.map((e) => ({ from: e.from, to: e.to, w: e.nums[0] })),
  };
}

export const JOHNSON: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'johnson',
  legend: [
    { state: 'new', label: 'Helper vertex q and its edges' },
    { state: 'compare', label: 'Distance just improved' },
    { state: 'active', label: 'Vertex taken by Dijkstra' },
    { state: 'visited', label: 'Settled' },
    { state: 'path', label: 'Shortest-path tree' },
    { state: 'removed', label: 'Negative cycle' },
    { state: 'found', label: 'Distance filled in' },
  ],
  fields: [
    {
      id: 'edges',
      label: 'Directed edges (A>B -2 = weight −2)',
      kind: 'text',
      default: 'A>B 3, A>C 8, A>E -4, B>D 1, B>E 7, C>B 4, D>A 2, D>C -5, E>D 6',
    },
  ],
  examples: [
    { label: 'No negative edges', values: { edges: 'A>B 4, A>C 1, C>B 2, B>D 1, C>D 5, D>A 3' } },
    { label: 'A negative cycle', values: { edges: 'A>B 1, B>C -3, C>A 1, C>D 2' } },
    { label: 'Not every pair connected', values: { edges: 'A>B -2, B>C 3, D>C -1, D>E 2' } },
  ],
  help: 'Dijkstra is fast but breaks on negative edges. Johnson gives every vertex a height h(v) from one Bellman-Ford run and changes each weight by the difference in height; all weights become ≥ 0 while the shortest paths stay the same, so Dijkstra can run from every vertex.',
  code: () => CODE,
  random: (rand, v) => {
    const names = letters(randomInt(rand, 3, 6));
    const parts = new Map<string, string>();
    for (let k = 0; k < names.length * 2; k++) {
      const a = names[randomInt(rand, 0, names.length - 1)];
      const b = names[randomInt(rand, 0, names.length - 1)];
      if (a !== b) parts.set(`${a}>${b}`, `${a}>${b} ${randomInt(rand, -3, 9)}`);
    }
    if (!parts.size) parts.set('A>B', 'A>B 2');
    return { ...v, edges: [...parts.values()].join(', ') };
  },
  run: (v) => {
    const { names, edges } = readWeightedGraph(v['edges']);
    const n = names.length;
    const ring = ringPlaces(names, 130);
    const center = { x: 180, y: 160 };
    const pair = edges.map((e) => edges.some((o) => o.from === e.to && o.to === e.from));

    let showQ = true;
    let h = new Map<string, number>([...names.map((x) => [x, Infinity] as const), [Q, 0]]);
    let weights: number[] | null = null;
    let hotEdges = new Map<number, VisualState>();
    let hotNodes = new Map<string, VisualState>();
    let subs = new Map<string, string>();
    let row = -1;
    const dist: number[][] = names.map(() => names.map(() => NaN));

    const t = new SceneTracer(() => {
      const nodes = names.map((x) => ({
        id: x,
        ...ring.get(x)!,
        label: x,
        sub: subs.get(x),
        badge: weights ? `h ${num(h.get(x)!)}` : undefined,
        state: hotNodes.get(x) ?? 'default',
      }));
      const graphEdges = edges.map((e, i) => ({
        id: `${e.from}>${e.to}`,
        from: e.from,
        to: e.to,
        directed: true,
        curve: pair[i] ? 18 : undefined,
        label: weights ? `${num(e.w)}→${weights[i]}` : num(e.w),
        state: hotEdges.get(i) ?? 'default',
      }));
      if (showQ) {
        nodes.push({
          id: Q,
          ...center,
          label: Q,
          sub: undefined,
          badge: undefined,
          state: 'new',
        });
        for (const x of names)
          graphEdges.push({
            id: `${Q}>${x}`,
            from: Q,
            to: x,
            directed: true,
            curve: undefined,
            label: '0',
            state: 'new',
          });
      }
      return {
        chips: [
          { label: 'vertices', value: n },
          { label: 'edges', value: edges.length },
          { label: 'negative edges', value: edges.filter((e) => e.w < 0).length },
        ],
        panels: [
          graphPanel(
            weights ? 'graph (edge: w → w′, badge = h)' : 'graph (edge weight w)',
            nodes,
            graphEdges,
          ),
          cellsPanel(
            'height h(v) = distance from q',
            names.map((x) => num(h.get(x)!)),
            Object.fromEntries(
              names.map((x, i) => [i, hotNodes.get(x) === 'compare' ? 'compare' : undefined]),
            ),
            [],
            [...names],
          ),
          matrixPanel(
            'shortest distance d(row → column)',
            dist.map((r) => r.map((d) => (Number.isNaN(d) ? '' : num(d)))),
            (r) => (r === row ? 'found' : undefined),
            { rows: [...names], cols: [...names] },
          ),
        ],
      };
    });

    const negatives = edges.filter((e) => e.w < 0);
    t.snap(
      `Goal: the shortest distance between every pair of the ${n} vertices, although ${negatives.length ? `${plural(negatives.length, 'edge')} (${negatives.map((e) => `${e.from}→${e.to} ${num(e.w)}`).join(', ')}) ${negatives.length === 1 ? 'is' : 'are'} negative – which breaks Dijkstra` : 'no edge is negative here, so Dijkstra alone would work, but the same steps run anyway'}. Johnson's trick: first give every vertex a height, then tilt every edge by the height difference so that all weights become ≥ 0 – without changing which paths are shortest.`,
      -1,
      { n, edges: edges.length, negative: negatives.length },
    );
    t.snap(
      `Add a helper vertex q with an edge of weight 0 to every vertex. Now one Bellman-Ford run from q reaches everybody, and no distance from q can be above 0.`,
      0,
      { q: '0 → all' },
    );

    // Bellman-Ford from q over the graph plus the helper edges
    const all: WeightedEdge[] = [...edges, ...names.map((x) => ({ from: Q, to: x, w: 0 }))];
    let settled = false;
    for (let pass = 1; pass <= n; pass++) {
      const changed: string[] = [];
      const next = new Map(h);
      hotEdges = new Map();
      for (const [i, e] of all.entries()) {
        const du = next.get(e.from)!;
        if (du !== Infinity && du + e.w < next.get(e.to)!) {
          next.set(e.to, du + e.w);
          changed.push(`${e.to} = ${num(du)} + ${term(e.w)} = ${num(du + e.w)}`);
          if (i < edges.length) hotEdges.set(i, 'compare');
        }
      }
      h = next;
      hotNodes = new Map(changed.map((c) => [c.split(' ')[0], 'compare' as VisualState]));
      t.snap(
        changed.length
          ? `Bellman-Ford pass ${pass}: relax every edge once. Improved: ${changed.slice(0, 6).join('; ')}${changed.length > 6 ? ` and ${changed.length - 6} more` : ''}.`
          : `Bellman-Ford pass ${pass}: no distance improves, so the heights are final: ${names.map((x) => `h(${x}) = ${num(h.get(x)!)}`).join(', ')}.`,
        1,
        Object.fromEntries(names.map((x) => [`h(${x})`, num(h.get(x)!)])),
      );
      if (!changed.length) {
        settled = true;
        break;
      }
    }
    if (!settled) {
      // n passes are enough for n + 1 vertices; an improvement now means a negative cycle
      const cycle = edges
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => h.get(e.from)! + e.w < h.get(e.to)!);
      if (cycle.length) {
        hotEdges = new Map(cycle.map(({ i }) => [i, 'removed' as VisualState]));
        hotNodes = new Map(cycle.map(({ e }) => [e.to, 'removed' as VisualState]));
        t.snap(
          `After ${n} passes – one per vertex besides q – one more check still improves ${cycle.map(({ e }) => `${e.from}→${e.to}`).join(', ')}. A shortest path never needs more than ${n} edges, so this can only mean a negative cycle: going round it again and again makes paths ever cheaper.`,
          2,
          { 'negative cycle': 'yes' },
        );
        return t.finish(
          `Stop: with a negative cycle "the shortest distance" does not exist for vertices that can reach it, so Johnson (like Bellman-Ford and Floyd-Warshall) reports the cycle instead of distances.`,
          2,
          { 'negative cycle': 'yes' },
        );
      }
      hotNodes = new Map();
      hotEdges = new Map();
      t.snap(
        `One more check over every edge improves nothing, so there is no negative cycle and the heights are final: ${names.map((x) => `h(${x}) = ${num(h.get(x)!)}`).join(', ')}.`,
        2,
        { 'negative cycle': 'no' },
      );
    }

    hotNodes = new Map();
    hotEdges = new Map();
    showQ = false;
    weights = edges.map((e) => e.w + h.get(e.from)! - h.get(e.to)!);
    t.snap(
      `Reweight: w′(u, v) = w + h(u) − h(v). ${edges
        .slice(0, 5)
        .map(
          (e, i) =>
            `${e.from}→${e.to}: ${num(e.w)} + ${term(h.get(e.from)!)} − ${term(h.get(e.to)!)} = ${weights![i]}`,
        )
        .join(
          '; ',
        )}${edges.length > 5 ? '; …' : ''}. Every new weight is ≥ 0, because h(v) ≤ h(u) + w (q's distances obey the triangle rule). The helper q is no longer needed.`,
      3,
      { 'smallest w′': Math.min(...weights) },
    );

    let dijkstraSteps = 0;
    for (const [r, src] of names.entries()) {
      row = r;
      const d = new Map(names.map((x) => [x, Infinity]));
      const parent = new Map<string, number>();
      const done = new Set<string>();
      d.set(src, 0);
      subs = new Map([[src, '0']]);
      hotNodes = new Map();
      hotEdges = new Map();
      for (;;) {
        const u = names
          .filter((x) => !done.has(x) && d.get(x)! < Infinity)
          .sort((a, b) => d.get(a)! - d.get(b)! || a.localeCompare(b))[0];
        if (u === undefined) break;
        done.add(u);
        dijkstraSteps++;
        const improved: string[] = [];
        edges.forEach((e, i) => {
          if (e.from !== u || done.has(e.to)) return;
          const nd = d.get(u)! + weights![i];
          if (nd < d.get(e.to)!) {
            d.set(e.to, nd);
            parent.set(e.to, i);
            improved.push(`${e.to}: ${d.get(u)} + ${weights![i]} = ${nd}`);
          }
        });
        hotNodes = new Map(names.map((x) => [x, done.has(x) ? 'visited' : 'default']));
        hotNodes.set(u, 'active');
        hotEdges = new Map([...parent.values()].map((i) => [i, 'path' as VisualState]));
        subs = new Map(names.filter((x) => d.get(x)! < Infinity).map((x) => [x, String(d.get(x))]));
        if (r === 0 || r === names.length - 1)
          t.snap(
            `Dijkstra from ${src} (weights w′): take ${u}, the closest unsettled vertex at d′ = ${d.get(u)}. ${improved.length ? `Relax its edges: ${improved.join('; ')}.` : 'None of its edges improves anything.'}`,
            4,
            { from: src, take: u, "d'": d.get(u)! },
          );
      }
      hotNodes = new Map(names.map((x) => [x, done.has(x) ? 'visited' : 'muted']));
      const back: string[] = [];
      for (const [c, x] of names.entries()) {
        const dd = d.get(x)!;
        dist[r][c] = dd === Infinity ? Infinity : dd - h.get(src)! + h.get(x)!;
        if (dd !== Infinity && x !== src)
          back.push(`${x}: ${dd} − ${term(h.get(src)!)} + ${term(h.get(x)!)} = ${num(dist[r][c])}`);
      }
      const unreachable = names.filter((x) => d.get(x) === Infinity);
      t.snap(
        `${r === 0 || r === names.length - 1 ? '' : `Dijkstra from ${src} (steps not shown one by one). `}Undo the tilt for row ${src}: d(${src}, v) = d′ − h(${src}) + h(v). ${back.length ? back.join('; ') : 'No other vertex is reachable'}${unreachable.length ? `; ${unreachable.join(', ')} cannot be reached (∞)` : ''}.`,
        5,
        { from: src, reachable: n - unreachable.length },
      );
    }

    row = -1;
    hotNodes = new Map();
    hotEdges = new Map();
    subs = new Map();
    t.snap(
      `Why the answer is right: any path from u to v changes by h(u) − h(v) under the new weights – the heights in between cancel out like a telescope. Every path between the same two vertices shifts by the same amount, so the shortest one stays the shortest.`,
      6,
    );
    const finite = dist.flat().filter((x) => Number.isFinite(x));
    return t.finish(
      `All ${n} × ${n} distances found with 1 Bellman-Ford run and ${n} Dijkstra runs (${dijkstraSteps} vertices taken). ${finite.length - n} of ${n * (n - 1)} ordered pairs are connected; the smallest distance is ${num(Math.min(...finite))}. Time O(V·E log V) – better than Floyd-Warshall's O(V³) when the graph has few edges.`,
      6,
      {
        bellmanFord: 1,
        dijkstra: n,
        distances: dist.map((r) => r.map(num).join(' ')).join(' | '),
      },
    );
  },
};
