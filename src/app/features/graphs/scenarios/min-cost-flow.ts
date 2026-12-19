import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, graphPanel, plural } from '../../../ui/scene-view/scene';
import { letters, num, parseEdgeList, pickVertex, term } from './edge-list';

const CODE = [
  'residual graph: edge u→v (capacity, cost) also gets a back edge v→u (0, −cost)',
  'while flow < F:',
  '  find the cheapest path s → t that still has free capacity (Bellman-Ford: costs can be negative)',
  '  if there is none: stop – the network cannot carry more',
  '  push d = min(free capacity along the path, F − flow)',
  '  forward edges: flow += d; back edges: flow −= d (undo an earlier choice)',
  '  total cost += d × path cost',
  'cheapest paths first ⇒ the total cost is the lowest for this amount of flow',
];

export interface FlowEdge {
  readonly from: string;
  readonly to: string;
  readonly cap: number;
  readonly cost: number;
}

/** One residual step of a path: the edge index and whether it is used backwards. */
export interface PathArc {
  readonly edge: number;
  readonly back: boolean;
}

export interface Augmentation {
  readonly arcs: readonly PathArc[];
  /** Cost of one unit along the path. */
  readonly unit: number;
  readonly d: number;
  /** Cheapest cost from the source to every vertex before pushing. */
  readonly dist: ReadonlyMap<string, number>;
  /** Flow on every edge after pushing. */
  readonly flow: readonly number[];
}

export interface FlowResult {
  readonly steps: readonly Augmentation[];
  readonly flow: readonly number[];
  readonly value: number;
  readonly cost: number;
  /** Cheapest costs of the last search, which found no path (when the demand was not met). */
  readonly stuck?: ReadonlyMap<string, number>;
}

/** Successive shortest paths with Bellman-Ford on the residual graph. */
export function minCostFlow(
  names: readonly string[],
  edges: readonly FlowEdge[],
  s: string,
  t: string,
  demand: number,
): FlowResult {
  const flow = edges.map(() => 0);
  const steps: Augmentation[] = [];
  let value = 0;
  let cost = 0;
  while (value < demand) {
    const dist = new Map(names.map((v) => [v, Infinity]));
    const prev = new Map<string, PathArc>();
    dist.set(s, 0);
    for (let round = 0; round < names.length - 1; round++) {
      let changed = false;
      edges.forEach((e, i) => {
        const arcs: [string, string, number, number, boolean][] = [
          [e.from, e.to, e.cap - flow[i], e.cost, false],
          [e.to, e.from, flow[i], -e.cost, true],
        ];
        for (const [u, v, free, c, back] of arcs) {
          if (free <= 0 || dist.get(u) === Infinity) continue;
          if (dist.get(u)! + c < dist.get(v)!) {
            dist.set(v, dist.get(u)! + c);
            prev.set(v, { edge: i, back });
            changed = true;
          }
        }
      });
      if (!changed) break;
    }
    if (dist.get(t) === Infinity) return { steps, flow, value, cost, stuck: dist };
    const arcs: PathArc[] = [];
    for (let v = t; v !== s;) {
      const a = prev.get(v)!;
      arcs.unshift(a);
      v = a.back ? edges[a.edge].to : edges[a.edge].from;
    }
    const free = arcs.map((a) => (a.back ? flow[a.edge] : edges[a.edge].cap - flow[a.edge]));
    const d = Math.min(demand - value, ...free);
    for (const a of arcs) flow[a.edge] += a.back ? -d : d;
    value += d;
    cost += d * dist.get(t)!;
    steps.push({ arcs, unit: dist.get(t)!, d, dist, flow: [...flow] });
  }
  return { steps, flow, value, cost };
}

/** Columns by distance (in edges) from the source; the sink in the last column. */
function layered(
  names: readonly string[],
  edges: readonly FlowEdge[],
  s: string,
  t: string,
): Map<string, { x: number; y: number }> {
  const depth = new Map([[s, 0]]);
  const queue = [s];
  while (queue.length) {
    const u = queue.shift()!;
    for (const e of edges)
      if (e.from === u && !depth.has(e.to)) {
        depth.set(e.to, depth.get(u)! + 1);
        queue.push(e.to);
      }
  }
  let last = Math.max(2, ...[...depth].filter(([v]) => v !== t).map(([, d]) => d + 1));
  if (depth.has(t)) last = Math.max(last, depth.get(t)!);
  const col = new Map(
    names.map((v) => [v, v === t ? last : Math.min(depth.get(v) ?? last - 1, last - 1)]),
  );
  const out = new Map<string, { x: number; y: number }>();
  for (let c = 0; c <= last; c++) {
    const here = names.filter((v) => col.get(v) === c);
    here.forEach((v, i) =>
      out.set(v, { x: 60 + c * 150, y: Math.round(170 + (i - (here.length - 1) / 2) * 110) }),
    );
  }
  return out;
}

/** Reads the network and the source, sink and demand. */
export function readFlowNetwork(v: Readonly<Record<string, string>>) {
  const list = parseEdgeList(v['edges'], {
    directed: true,
    example: 'S>A 4/2 (capacity 4, cost 2 per unit)',
    numbers: [
      { name: 'capacity', lo: 1, hi: 99 },
      { name: 'cost', lo: 0, hi: 99 },
    ],
    maxEdges: 16,
    maxNodes: 8,
  });
  const s = pickVertex(v['source'], 'source', list.names);
  const t = pickVertex(v['sink'], 'sink', list.names);
  if (s === t) throw new InputError('The source and the sink must be different vertices.');
  const demand = parseOneInt(v['demand'], 'the amount of flow F', 1, 99);
  const edges: FlowEdge[] = list.edges.map((e) => ({
    from: e.from,
    to: e.to,
    cap: e.nums[0],
    cost: e.nums[1],
  }));
  return { names: list.names, edges, s, t, demand };
}

export const MIN_COST_FLOW: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'min-cost-flow',
  legend: [
    { state: 'path', label: 'Cheapest path, used forwards' },
    { state: 'swap', label: 'Used backwards: flow is undone' },
    { state: 'visited', label: 'Carries flow' },
    { state: 'sorted', label: 'Full' },
    { state: 'active', label: 'Source and sink' },
  ],
  fields: [
    {
      id: 'edges',
      label: 'Edges (S>A 4/2 = capacity 4, cost 2 per unit)',
      kind: 'text',
      default: 'S>A 2/1, S>B 2/4, S>C 2/2, A>B 2/1, A>T 2/4, B>T 2/1, C>T 2/3',
    },
    { id: 'source', label: 'Source s', kind: 'text', default: 'S' },
    { id: 'sink', label: 'Sink t', kind: 'text', default: 'T' },
    { id: 'demand', label: 'Flow to send F', kind: 'number', default: '6', min: 1, max: 99 },
  ],
  examples: [
    { label: 'Less flow: no undo needed', values: { demand: '4' } },
    {
      label: 'Shipping from 2 depots',
      values: {
        edges: 'S>D1 5/0, S>D2 4/0, D1>X 3/2, D1>Y 4/5, D2>X 2/3, D2>Y 3/1, X>T 4/0, Y>T 5/0',
        source: 'S',
        sink: 'T',
        demand: '8',
      },
    },
    { label: 'Asking for too much', values: { demand: '9' } },
  ],
  help: 'Every edge has a capacity and a price per unit of flow. The algorithm always sends the next units along the cheapest path that still has room; a back edge with a negative price lets a later path take back flow that an earlier, greedy path sent the wrong way.',
  code: () => CODE,
  random: (rand, v) => {
    const mids = letters(randomInt(rand, 2, 4));
    const parts = new Set<string>();
    for (const m of mids) {
      parts.add(`S>${m} ${randomInt(rand, 1, 5)}/${randomInt(rand, 0, 6)}`);
      parts.add(`${m}>T ${randomInt(rand, 1, 5)}/${randomInt(rand, 0, 6)}`);
    }
    for (let i = 0; i + 1 < mids.length; i++)
      if (rand() < 0.7)
        parts.add(`${mids[i]}>${mids[i + 1]} ${randomInt(rand, 1, 4)}/${randomInt(rand, 0, 3)}`);
    return {
      ...v,
      edges: [...parts].join(', '),
      source: 'S',
      sink: 'T',
      demand: String(randomInt(rand, 2, 10)),
    };
  },
  run: (v) => {
    const { names, edges, s, t: sink, demand } = readFlowNetwork(v);
    const places = layered(names, edges, s, sink);
    const result = minCostFlow(names, edges, s, sink, demand);
    const pair = edges.map((e) => edges.some((o) => o.from === e.to && o.to === e.from));

    let flow: readonly number[] = edges.map(() => 0);
    let path: readonly PathArc[] = [];
    let dist: ReadonlyMap<string, number> | null = null;
    let sent = 0;
    let total = 0;
    let used = 0;

    const t = new SceneTracer(() => {
      const onPath = new Map(path.map((a) => [a.edge, a.back]));
      const pathNodes = new Set(path.flatMap((a) => [edges[a.edge].from, edges[a.edge].to]));
      const edgeState = (i: number): VisualState => {
        if (onPath.has(i)) return onPath.get(i) ? 'swap' : 'path';
        if (flow[i] === edges[i].cap) return 'sorted';
        return flow[i] > 0 ? 'visited' : 'default';
      };
      return {
        chips: [
          { label: 'flow', value: `${sent} / ${demand}` },
          { label: 'total cost', value: total },
          { label: 'paths used', value: used },
        ],
        panels: [
          graphPanel(
            'network (edge: flow/capacity, cost)',
            names.map((x) => ({
              id: x,
              ...places.get(x)!,
              label: x,
              badge: x === s ? 'source' : x === sink ? 'sink' : undefined,
              sub: dist ? `${num(dist.get(x)!)}` : undefined,
              state: x === s || x === sink ? 'active' : pathNodes.has(x) ? 'path' : 'default',
            })),
            edges.map((e, i) => ({
              id: `${e.from}>${e.to}`,
              from: e.from,
              to: e.to,
              directed: true,
              curve: pair[i] ? 20 : undefined,
              label: `${flow[i]}/${e.cap}, ${e.cost}`,
              state: edgeState(i),
            })),
          ),
          cellsPanel(
            'cheapest path in the residual graph',
            path.length
              ? path.map((a) => {
                  const e = edges[a.edge];
                  return a.back
                    ? `${e.to}⇢${e.from} ${num(-e.cost)}`
                    : `${e.from}→${e.to} ${e.cost}`;
                })
              : ['–'],
            Object.fromEntries(path.map((a, i) => [i, a.back ? 'swap' : 'path'])),
          ),
        ],
      };
    });

    const capOut = edges.filter((e) => e.from === s).reduce((x, e) => x + e.cap, 0);
    t.snap(
      `Goal: send F = ${demand} units from ${s} to ${sink} as cheaply as possible. Each edge carries at most its capacity and charges its cost for every unit. Idea: always use the cheapest path that still has room. Pushing flow can be undone later: an edge u→v with flow on it gets a back edge v→u with cost −cost, so taking it back refunds the price.`,
      0,
      { F: demand, 'capacity out of s': capOut },
    );
    for (const [k, step] of result.steps.entries()) {
      dist = step.dist;
      path = step.arcs;
      const parts = step.arcs.map((a) =>
        a.back ? term(-edges[a.edge].cost) : String(edges[a.edge].cost),
      );
      const route = [s, ...step.arcs.map((a) => (a.back ? edges[a.edge].from : edges[a.edge].to))];
      const undo = step.arcs.filter((a) => a.back);
      t.snap(
        `Search ${k + 1}: Bellman-Ford finds the cheapest route from ${s} with free room (sub-labels = cheapest cost to each vertex). To ${sink}: ${route.join('→')}, ${parts.join(' + ')} = ${step.unit} per unit.${undo.length ? ` It runs backwards over ${undo.map((a) => `${edges[a.edge].from}→${edges[a.edge].to}`).join(', ')}: that takes flow back from an earlier path and refunds its cost.` : ''}`,
        2,
        { path: route.join('→'), 'cost per unit': step.unit },
      );
      const free = step.arcs.map((a) => (a.back ? flow[a.edge] : edges[a.edge].cap - flow[a.edge]));
      flow = step.flow;
      sent += step.d;
      used++;
      total += step.d * step.unit;
      t.snap(
        `Push d = min(free room ${free.join(', ')}; still needed ${demand - sent + step.d}) = ${step.d}. ${undo.length ? `Forward edges gain ${step.d}, the back step removes ${step.d} from ${undo.map((a) => `${edges[a.edge].from}→${edges[a.edge].to}`).join(', ')}. ` : `Every edge on the path gains ${step.d}. `}Cost += ${step.d} × ${step.unit} = ${step.d * step.unit}, total ${total}.`,
        step.arcs.some((a) => a.back) ? 5 : 6,
        { d: step.d, flow: sent, 'total cost': total },
      );
      path = [];
    }
    if (result.stuck) {
      dist = result.stuck;
      t.snap(
        `No path from ${s} to ${sink} has free room left (${sink} is out of reach at ∞). The network is full after ${sent} of the ${demand} units asked for: ${sent} is its maximum flow.`,
        3,
        { flow: sent, F: demand },
      );
    }
    dist = null;
    return t.finish(
      `${sent === demand ? `All ${demand} units` : `Only ${sent} of ${demand} units`} sent along ${plural(result.steps.length, 'path')} for a total cost of ${total}. Because every unit went along the cheapest path available at its time (with refunds through back edges), no cheaper way to send ${sent} units exists. Each search is a Bellman-Ford run, O(V·E).`,
      7,
      { flow: sent, cost: total, paths: result.steps.length },
    );
  },
};
