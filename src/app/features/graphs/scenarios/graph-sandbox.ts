import { SandboxScenario, endedEarly } from '../../../layout/sandbox-page/sandbox';
import { circleLayout } from '../../../shared/geometry/tree-layout';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, graphPanel, plural } from '../../../ui/scene-view/scene';

interface Net {
  readonly names: string[];
  readonly edges: { readonly a: string; readonly b: string; readonly w: number }[];
  readonly links: Record<string, [string, number][]>;
  readonly start: string;
}

export function readNet(v: Readonly<Record<string, string>>): Net {
  const parts = (v['edges'] ?? '')
    .split(/[,;]+/)
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);
  if (!parts.length) throw new InputError('Enter some edges, e.g. A-B, B-C 4.');
  if (parts.length > 20) throw new InputError('Please use at most 20 edges.');
  const links: Record<string, [string, number][]> = {};
  const edges = parts.map((p) => {
    const m = /^([A-Z0-9]{1,2})-([A-Z0-9]{1,2})(?:\s+(\d{1,2}))?$/.exec(p);
    if (!m || m[1] === m[2]) throw new InputError(`"${p}" is not an edge. Write A-B or A-B 4.`);
    const w = Number(m[3] ?? 1);
    (links[m[1]] ??= []).push([m[2], w]);
    (links[m[2]] ??= []).push([m[1], w]);
    return { a: m[1], b: m[2], w };
  });
  const names = Object.keys(links).sort();
  if (names.length > 12) throw new InputError('Please use at most 12 vertices.');
  for (const list of Object.values(links)) list.sort((x, y) => x[0].localeCompare(y[0]));
  const start = (v['start'] ?? '').trim().toUpperCase();
  if (!links[start]) throw new InputError(`The start must be one of ${names.join(', ')}.`);
  return { names, edges, links, start };
}

/** Names the order if it is one that BFS or DFS could have produced. */
export function describeOrder(order: readonly string[], net: Net): string {
  const fits = (pickFrom: (done: readonly string[]) => readonly string[]) =>
    order.every((v, i) => {
      if (!i) return v === net.start;
      const done = order.slice(0, i);
      const open = (u: string) => net.links[u].map((l) => l[0]).filter((x) => !done.includes(x));
      const from = pickFrom(done).find((u) => open(u).length);
      return !!from && open(from).includes(v);
    });
  const bfs = fits((d) => d);
  const dfs = fits((d) => [...d].reverse());
  if (bfs && dfs) return 'On this graph that is both a breadth-first and a depth-first order.';
  if (bfs) return 'That is a breadth-first order: near vertices first.';
  if (dfs) return 'That is a depth-first order: one way to its end, then back.';
  return 'The order is neither breadth-first nor depth-first – a strategy of your own.';
}

export const GRAPH_SANDBOX: SandboxScenario = {
  kind: 'sandbox',
  topicId: 'graph-sandbox',
  legend: [
    { state: 'compare', label: 'neighbours(v)' },
    { state: 'active', label: 'visit(v) now' },
    { state: 'visited', label: 'Visited' },
    { state: 'removed', label: 'Visited twice / missed' },
  ],
  fields: [
    {
      id: 'edges',
      label: 'Edges (weight optional)',
      kind: 'text',
      default: 'A-B 2, A-C 5, B-D 1, C-D 3, D-E 4, C-F 2, E-G 1, F-G 6',
    },
    { id: 'start', label: 'Start', kind: 'text', default: 'A' },
  ],
  tools: [
    { call: 'start', text: 'is the name of the first vertex, e.g. "A".' },
    { call: 'neighbours(v)', text: 'returns the names next to v, in alphabetical order.' },
    { call: 'weight(u, v)', text: 'returns the cost of the edge, or Infinity if there is none.' },
    { call: 'visit(v)', text: 'visits a vertex. Visit everything you can reach exactly once.' },
  ],
  signature: () => 'function traverse(start, neighbours, weight, visit) {',
  starters: [
    {
      id: 'bfs',
      label: 'Breadth-first search',
      code: `// A queue: first in, first out.
const queue = [start];
const seen = new Set([start]);
while (queue.length) {
  const v = queue.shift();
  visit(v);
  for (const next of neighbours(v)) {
    if (!seen.has(next)) {
      seen.add(next);
      queue.push(next);
    }
  }
}`,
    },
    {
      id: 'dfs',
      label: 'Depth-first search',
      code: `// Recursion: follow one way to its end, then step back.
const seen = new Set();
function go(v) {
  seen.add(v);
  visit(v);
  for (const next of neighbours(v)) {
    if (!seen.has(next)) go(next);
  }
}
go(start);`,
    },
    {
      id: 'cheapest',
      label: 'Cheapest first (Dijkstra)',
      code: `// Always take the open vertex with the smallest distance.
const dist = { [start]: 0 };
const done = new Set();
while (true) {
  let best = null;
  for (const v in dist) {
    if (!done.has(v) && (best === null || dist[v] < dist[best])) best = v;
  }
  if (best === null) break;
  done.add(best);
  visit(best);
  for (const next of neighbours(best)) {
    const d = dist[best] + weight(best, next);
    if (dist[next] === undefined || d < dist[next]) dist[next] = d;
  }
}`,
    },
    {
      id: 'bug',
      label: 'Find the bug',
      code: `// This walk visits some vertices more than once. Why?
const queue = [start];
const seen = new Set();
while (queue.length) {
  const v = queue.shift();
  seen.add(v);
  visit(v);
  for (const next of neighbours(v)) {
    if (!seen.has(next)) queue.push(next);
  }
}`,
    },
  ],
  random: (rand) => {
    const names = 'ABCDEFG'.split('');
    const edges = new Set(names.slice(1).map((v, i) => `${names[randomInt(rand, 0, i)]}-${v}`));
    for (let k = 0; k < 4; k++) {
      const a = randomInt(rand, 0, 5);
      edges.add(`${names[a]}-${names[randomInt(rand, a + 1, 6)]}`);
    }
    return { edges: [...edges].map((e) => `${e} ${randomInt(rand, 1, 9)}`).join(', '), start: 'A' };
  },
  prepare: (v) => {
    const net = readNet(v);
    return {
      tool: 'graph',
      params: ['start', 'neighbours', 'weight', 'visit'],
      values: { start: net.start },
      links: net.links,
    };
  },
  frames: (v, result) => {
    const net = readNet(v);
    const at = circleLayout(net.names.length, 190, 160, 130);
    const order: string[] = [];
    const bad = new Set<string>();
    let hot: [string, VisualState] | null = null;
    const t = new SceneTracer(() => ({
      panels: [
        graphPanel(
          'graph',
          net.names.map((id, i) => ({
            id,
            ...at[i],
            label: id,
            badge: order.includes(id)
              ? String(order.indexOf(id) + 1)
              : id === net.start
                ? 'start'
                : undefined,
            state:
              hot?.[0] === id
                ? hot[1]
                : bad.has(id)
                  ? 'removed'
                  : order.includes(id)
                    ? 'visited'
                    : 'default',
          })),
          net.edges.map((e, i) => ({
            id: `e${i}`,
            from: e.a,
            to: e.b,
            label: String(e.w),
            state:
              hot?.[1] === 'compare' && (e.a === hot[0] || e.b === hot[0]) ? 'compare' : 'default',
          })),
        ),
        cellsPanel('visited, in your order', order),
      ],
    }));
    t.snap(
      `Goal: start at ${net.start} and visit every vertex you can reach exactly once. The drawing shows what your code does.`,
    );
    for (const op of result.ops) {
      const x = String(op.args[0]);
      if (op.name === 'neighbours') {
        hot = [x, 'compare'];
        t.snap(`neighbours(${x}) → ${op.result}.`, -1, { v: x });
        continue;
      }
      const again = order.includes(x);
      if (again) bad.add(x);
      else order.push(x);
      hot = [x, again ? 'removed' : 'active'];
      t.snap(
        again
          ? `visit(${x}) – but ${x} was visited before!`
          : `visit(${x}): number ${order.length} in your order.`,
        -1,
        { v: x, visited: order.length },
      );
    }
    hot = null;
    const early = endedEarly(t, result);
    if (early) return early;
    const reach = [net.start];
    for (const u of reach) for (const [w] of net.links[u]) if (!reach.includes(w)) reach.push(w);
    const missed = reach.filter((x) => !order.includes(x));
    missed.forEach((x) => bad.add(x));
    const twice = result.ops.filter((o) => o.name === 'visit').length - order.length;
    const ok = !missed.length && !twice;
    return t.finish(
      ok
        ? `Well done: all ${plural(reach.length, 'reachable vertex', 'reachable vertices')} visited once. ${describeOrder(order, net)}`
        : `Not yet: ${[missed.length ? `${missed.join(', ')} ${missed.length === 1 ? 'was' : 'were'} never visited` : '', twice ? `${plural(twice, 'visit')} too many` : ''].filter(Boolean).join(' and ')}. ${twice ? 'Remember a vertex when you put it on the list, not when you take it off.' : 'Does your code look at every neighbour?'}`,
      -1,
      { visited: order.length, reachable: reach.length, ok },
    );
  },
};
