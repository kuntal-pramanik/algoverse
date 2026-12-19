import type { AlgorithmInfo } from '../../../shared/player/frame';
import type { VisualState } from '../../../shared/visual/visual-state';
import type { DsItem } from '../models/graph';
// Type-only imports keep this file free of a runtime cycle with graph-engine.ts.
import type { Graph, GraphTracer } from './graph-engine';

export type MoreGraphAlgorithmId =
  'tarjan-scc' | 'euler-path' | 'zero-one-bfs' | 'bipartite-matching';

export const MORE_INFO: Record<MoreGraphAlgorithmId, AlgorithmInfo> = {
  'tarjan-scc': {
    id: 'tarjan-scc',
    name: "Tarjan's SCC",
    pseudocode: [
      'time ← 0; stack ← empty; dfs(v) for each unvisited v',
      'dfs(u): disc[u] ← low[u] ← ++time; stack.push(u)',
      '  for each edge u → v',
      '    v not visited: dfs(v); low[u] ← min(low[u], low[v])',
      '    v on the stack: low[u] ← min(low[u], disc[v])',
      '  if low[u] = disc[u]: pop the stack down to u = one component',
      'done – one DFS, no reversed graph',
    ],
  },
  'euler-path': {
    id: 'euler-path',
    name: "Euler Path (Hierholzer's)",
    pseudocode: [
      'count the degree of every vertex',
      'no vertex or exactly two with odd degree – otherwise impossible',
      'stack ← [start]; path ← empty',
      'while stack is not empty',
      '  u ← stack.top has an unused edge u–v: use it; stack.push(v)',
      '  no unused edge left: path.push(stack.pop())',
      'reverse the path: every edge exactly once',
    ],
  },
  'zero-one-bfs': {
    id: 'zero-one-bfs',
    name: '0-1 BFS',
    pseudocode: [
      'dist[*] ← ∞; dist[s] ← 0; deque ← [s]',
      'while deque is not empty',
      '  u ← deque.popFront(); skip it if it is finished',
      '  for each edge (u, v, w) with dist[u] + w < dist[v]',
      '    dist[v] ← dist[u] + w; parent[v] ← u',
      '    w = 0: deque.pushFront(v)   ▸ same distance, next in line',
      '    w = 1: deque.pushBack(v)    ▸ one further, at the end',
      'done – shortest distances without a priority queue',
    ],
  },
  'bipartite-matching': {
    id: 'bipartite-matching',
    name: 'Bipartite Matching (augmenting paths)',
    pseudocode: [
      'split the vertices into a left and a right side',
      'for each left vertex u: seen ← empty; try(u)',
      'try(u): for each right neighbour v not in seen',
      '  seen.add(v)',
      '  if v is free or try(partner of v): match u with v; return yes',
      '  return no                   ▸ u stays single for now',
      'done – no further pair is possible',
    ],
  },
};

export const MORE_INTRO: Record<MoreGraphAlgorithmId, (s: string, t: string | null) => string> = {
  'tarjan-scc': () =>
    'Goal: find the groups in which every vertex can reach every other along the arrows – with a single DFS. Each vertex gets a number when it is discovered and a "low-link": the smallest number it can get back to. If that is its own number, it is the head of a group.',
  'euler-path': () =>
    'Goal: walk along every edge exactly once, like drawing a figure without lifting the pen. That works only if no vertex or exactly two vertices have an odd number of edges. Hierholzer walks until stuck, then inserts detours while backing up.',
  'zero-one-bfs': (s, t) =>
    `Goal: shortest distances from ${s}${t ? ` (and the route to ${t})` : ''} when every edge costs 0 or 1 – for example "free road" or "toll". A double-ended queue keeps the vertices sorted by distance on its own, so no priority queue is needed.`,
  'bipartite-matching': () =>
    'Goal: form as many pairs as possible between two sides, for example people and jobs, with nobody in two pairs. If a wanted partner is taken, ask the other person to switch – such a chain of switches is an "augmenting path".',
};

/** Why one of these algorithms cannot run on a graph (null = fine). */
export function moreIncompatibility(
  id: string,
  g: { directed: boolean; edges: readonly { w?: number }[] },
): string | null {
  if (id === 'tarjan-scc' && !g.directed)
    return 'Strongly connected components are about one-way arrows – write edges with ">" (e.g. A>B).';
  if (id === 'bipartite-matching' && g.directed)
    return 'Matching works on undirected graphs – write edges with "-" (e.g. A-X).';
  if (id === 'zero-one-bfs' && g.edges.some((e) => ![0, 1].includes(e.w ?? 1)))
    return '0-1 BFS needs edges that cost 0 or 1 (e.g. A-B 0, B-C 1).';
  return null;
}

const ids = (
  items: readonly string[],
  state: (v: string, i: number) => VisualState | undefined,
  caption?: (v: string) => string,
): DsItem[] =>
  items.map((v, i) => ({ id: `${v}#${i}`, value: v, state: state(v, i), caption: caption?.(v) }));

// ── Tarjan ───────────────────────────────────────────────────────

export function tarjanScc(t: GraphTracer, g: Graph, tones: readonly VisualState[]): string[][] {
  const disc = new Map<string, number>();
  const low = new Map<string, number>();
  const comp = new Map<string, number>();
  const stack: string[] = [];
  const groups: string[][] = [];
  let time = 0;
  t.columns = ['node', 'disc / low', 'component'];
  t.structure = () => ({ label: 'Stack (bottom → top)', items: ids(stack, () => 'frontier') });
  t.chips = () => ({ label: 'Components', chips: groups.map((m) => `{${m.join(',')}}`) });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: disc.has(v) ? `${disc.get(v)} / ${low.get(v)}` : '–',
      parent: comp.has(v) ? `C${comp.get(v)}` : '–',
      state: comp.has(v) ? tones[(comp.get(v)! - 1) % tones.length] : undefined,
    }));
  const tag = (v: string) => t.sub.set(v, `${disc.get(v)}/${low.get(v)}`);
  t.snap('No vertex has a number yet. Below each vertex you will see disc / low.', 0);
  const dfs = (u: string): void => {
    time++;
    disc.set(u, time);
    low.set(u, time);
    stack.push(u);
    t.node.set(u, 'frontier');
    tag(u);
    t.hot([[u, 'active']]);
    t.snap(`Enter ${u}: it gets number ${time}, low = ${time}, and goes onto the stack.`, 1, {
      u,
      disc: time,
      low: time,
    });
    for (const { to: v, edge } of g.neighbours(u)) {
      const before = low.get(u)!;
      if (!disc.has(v)) {
        t.edge.set(edge, 'path');
        t.hot([[v, 'compare']], [[edge, 'active']]);
        t.snap(`${u} → ${v}: ${v} is new, so explore it first.`, 3, { u, v });
        dfs(v);
        low.set(u, Math.min(before, low.get(v)!));
        tag(u);
        t.hot([
          [u, 'active'],
          [v, 'compare'],
        ]);
        t.snap(
          `Back at ${u}: low[${u}] = min(${before}, low[${v}] = ${low.get(v)}) = ${low.get(u)}.`,
          3,
          { u, v, low: low.get(u)! },
        );
      } else if (!comp.has(v)) {
        low.set(u, Math.min(before, disc.get(v)!));
        tag(u);
        t.hot(
          [
            [u, 'active'],
            [v, 'compare'],
          ],
          [[edge, 'compare']],
        );
        t.snap(
          `${u} → ${v}: ${v} is still on the stack, so ${v} can reach ${u} and ${u} can get back to it. low[${u}] = min(${before}, disc[${v}] = ${disc.get(v)}) = ${low.get(u)}.`,
          4,
          { u, v, low: low.get(u)! },
        );
      } else {
        t.hot([[v, 'compare']], [[edge, 'compare']]);
        t.snap(
          `${u} → ${v}: ${v} already belongs to a finished component, so this arrow does not lead back.`,
          2,
          { u, v },
        );
      }
    }
    if (low.get(u) !== disc.get(u)) return;
    const members = stack.splice(stack.indexOf(u));
    groups.push(members);
    const tone = tones[(groups.length - 1) % tones.length];
    for (const m of members) {
      comp.set(m, groups.length);
      t.node.set(m, tone);
    }
    t.snap(
      `low[${u}] = disc[${u}] = ${disc.get(u)}: ${u} cannot get back any further, so it is the head of a group. Pop the stack down to ${u}: {${members.join(', ')}}.`,
      5,
      { u, component: groups.length },
    );
  };
  for (const v of g.ids) if (!disc.has(v)) dfs(v);
  const n = groups.length;
  t.result = `${n} strongly connected component${n === 1 ? '' : 's'}: ${groups.map((m) => `{${m.join(',')}}`).join(' ')}`;
  t.snap(
    `Finished after one DFS: ${n} component${n === 1 ? '' : 's'}. Kosaraju needs two passes for the same result.`,
    6,
    { components: n },
  );
  return groups;
}

// ── Euler path ───────────────────────────────────────────────────

export function eulerPath(t: GraphTracer, g: Graph): string[] | null {
  const directed = g.preset.directed;
  const used = new Set<string>();
  const deg = new Map<string, number>(g.ids.map((v) => [v, g.neighbours(v).length]));
  // directed: outgoing minus incoming edges; undirected: 1 when the degree is odd
  const odd = new Map<string, number>(
    g.ids.map((v) => [
      v,
      directed
        ? g.edges.filter((e) => e.from === v).length - g.edges.filter((e) => e.to === v).length
        : deg.get(v)! % 2,
    ]),
  );
  let stack: string[] = [];
  const path: string[] = [];
  const labels: Record<string, string> = {};
  let numbered = false;
  t.columns = ['node', directed ? 'out − in' : 'degree', 'unused'];
  const open = (v: string) => g.neighbours(v).filter((a) => !used.has(a.edge));
  t.structure = () => ({
    label: 'Stack (current walk)',
    items: ids(stack, (_, i) => (i === stack.length - 1 ? 'active' : 'frontier')),
  });
  t.chips = () => ({ label: 'Path, built backwards', chips: [...path] });
  t.edgeLabels = () => (numbered ? labels : undefined);
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: String(directed ? odd.get(v) : deg.get(v)),
      parent: String(open(v).length),
      state: odd.get(v) ? 'pivot' : undefined,
    }));
  const uneven = g.ids.filter((v) => odd.get(v) !== 0);
  uneven.forEach((v) => t.node.set(v, 'pivot'));
  g.ids.forEach((v) => t.sub.set(v, directed ? `${odd.get(v)}` : `deg ${deg.get(v)}`));
  t.snap(
    `A walk enters and leaves a vertex through two different edges, so first count ${directed ? 'the arrows out of and into' : 'the edges at'} every vertex.`,
    0,
    { edges: g.edges.length },
  );
  t.snap(
    directed
      ? `Count outgoing minus incoming edges. ${uneven.length ? `Not balanced: ${uneven.join(', ')}.` : 'Every vertex is balanced.'}`
      : `Count the edges at each vertex. ${uneven.length ? `Odd: ${uneven.join(', ')}.` : 'All counts are even.'}`,
    0,
    { uneven: uneven.length },
  );
  const plus = uneven.filter((v) => odd.get(v)! > 0);
  const fine = directed
    ? !uneven.length ||
      (uneven.length === 2 && plus.length === 1 && uneven.every((v) => Math.abs(odd.get(v)!) === 1))
    : uneven.length === 0 || uneven.length === 2;
  const fail = (why: string): null => {
    t.result = 'No Euler path';
    t.snap(`${why} So no walk uses every edge exactly once.`, 1, { possible: false });
    return null;
  };
  if (!g.edges.length) return fail('There are no edges to walk along.');
  if (!fine)
    return fail(
      directed
        ? 'Every visit needs one way in and one way out; at most the start may have one extra exit and the end one extra entry.'
        : `Passing through a vertex uses two edges, so only the start and the end may have an odd count – here there are ${uneven.length}.`,
    );
  const start = plus[0] ?? uneven[0] ?? g.ids.find((v) => deg.get(v)! > 0)!;
  t.hot([[start, 'active']]);
  t.snap(
    uneven.length
      ? `Exactly two vertices are uneven, so a path exists and must start at one of them: ${start}.`
      : `No vertex is uneven, so there is even a round trip (Euler circuit). Start at ${start}.`,
    2,
    { start },
  );
  stack = [start];
  while (stack.length) {
    const u = stack[stack.length - 1];
    const arc = open(u)[0];
    if (arc) {
      used.add(arc.edge);
      stack = [...stack, arc.to];
      t.edge.set(arc.edge, 'path');
      t.hot([[arc.to, 'active']], [[arc.edge, 'active']]);
      t.snap(`${u} still has an unused edge: walk to ${arc.to}.`, 4, {
        u,
        v: arc.to,
        'edges left': g.edges.length - used.size,
      });
    } else {
      stack = stack.slice(0, -1);
      path.push(u);
      t.hot([[u, 'found']]);
      t.snap(
        `${u} has no unused edge left: write it down and step back.${stack.length && open(stack[stack.length - 1]).length ? ` At ${stack[stack.length - 1]} a detour is still open – it gets inserted here.` : ''}`,
        5,
        { u, 'path length': path.length },
      );
    }
  }
  if (used.size < g.edges.length)
    return fail('Some edges lie in a separate part of the graph that the walk cannot reach.');
  path.reverse();
  // number the edges in walking order
  numbered = true;
  const free = new Set(g.edges.map((e) => e.id));
  for (let i = 1; i < path.length; i++) {
    const e = g.neighbours(path[i - 1]).find((a) => a.to === path[i] && free.has(a.edge))!;
    free.delete(e.edge);
    labels[e.edge] = String(i);
    t.edge.set(e.edge, 'found');
  }
  t.result = `Euler ${path[0] === path[path.length - 1] ? 'circuit' : 'path'}: ${path.join(' → ')}`;
  t.snap(
    `Read backwards, the list is the answer: ${path.join(' → ')}. All ${g.edges.length} edges are used exactly once (numbers show the order) in O(E) time.`,
    6,
    { edges: g.edges.length },
  );
  return path;
}

// ── 0-1 BFS ──────────────────────────────────────────────────────

export function zeroOneBfs(t: GraphTracer, g: Graph, s: string): Map<string, string> {
  const dist = new Map<string, number>([[s, 0]]);
  const parent = new Map<string, string>();
  const via = new Map<string, string>();
  const done = new Set<string>();
  let deque: { v: string; d: number }[] = [{ v: s, d: 0 }];
  t.columns = ['node', 'dist', 'parent'];
  t.structure = () => ({
    label: 'Deque (front → back)',
    items: deque.map((q, i) => ({
      id: `${q.v}#${i}`,
      value: q.v,
      caption: `d=${q.d}`,
      state: i === 0 ? 'active' : 'frontier',
    })),
  });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: dist.has(v) ? String(dist.get(v)) : '∞',
      parent: parent.get(v) ?? '–',
      state: done.has(v) ? 'visited' : dist.has(v) ? 'frontier' : undefined,
    }));
  t.sub.set(s, '0');
  t.node.set(s, 'frontier');
  t.snap(`dist[${s}] = 0 and the deque holds only ${s}.`, 0, { start: s });
  while (deque.length) {
    const { v: u } = deque[0];
    deque = deque.slice(1);
    if (done.has(u)) {
      t.hot([[u, 'compare']]);
      t.snap(`${u} was already finished with a shorter distance – skip this old entry.`, 2, { u });
      continue;
    }
    done.add(u);
    t.node.set(u, 'visited');
    t.hot([[u, 'active']]);
    const du = dist.get(u)!;
    t.snap(
      `Take ${u} from the front: nothing in the deque is closer, so dist[${u}] = ${du} is final.`,
      2,
      {
        u,
        'dist[u]': du,
      },
    );
    for (const { to: v, w, edge } of g.neighbours(u)) {
      if (done.has(v)) continue;
      const alt = du + w;
      const old = dist.get(v) ?? Infinity;
      if (alt >= old) {
        t.hot([[v, 'compare']], [[edge, 'compare']]);
        t.snap(`${u} → ${v} costs ${w}: ${du} + ${w} = ${alt} is not better than ${old}.`, 3, {
          u,
          v,
          w,
        });
        continue;
      }
      dist.set(v, alt);
      parent.set(v, u);
      const prev = via.get(v);
      if (prev) t.edge.delete(prev);
      via.set(v, edge);
      t.edge.set(edge, 'path');
      t.node.set(v, 'frontier');
      t.sub.set(v, String(alt));
      deque = w === 0 ? [{ v, d: alt }, ...deque] : [...deque, { v, d: alt }];
      t.hot([[v, 'new']], [[edge, 'active']]);
      t.snap(
        w === 0
          ? `${u} → ${v} is free: dist[${v}] = ${alt}, the same as ${u}. Put ${v} at the FRONT.`
          : `${u} → ${v} costs 1: dist[${v}] = ${du} + 1 = ${alt}. Put ${v} at the BACK.`,
        w === 0 ? 5 : 6,
        { u, v, w, 'dist[v]': alt },
      );
    }
  }
  t.result = `Distances from ${s}: ${g.ids.map((v) => `${v}=${dist.get(v) ?? '∞'}`).join(', ')}`;
  t.snap(
    `The deque is empty. Every vertex was finished once, so this takes O(V + E) – faster than Dijkstra's O(E log V).`,
    7,
    { reached: dist.size },
  );
  return parent;
}

// ── Bipartite matching ───────────────────────────────────────────

export function bipartiteMatching(t: GraphTracer, g: Graph): Map<string, string> | null {
  const side = new Map<string, 0 | 1>();
  const partner = new Map<string, string>();
  const pairEdge = new Map<string, string>();
  let seen = new Set<string>();
  const trail: string[] = [];
  t.columns = ['node', 'side', 'partner'];
  t.structure = () => ({
    label: 'Who is being asked',
    items: ids(trail, (_, i) => (i === trail.length - 1 ? 'active' : 'frontier')),
  });
  const left = () => g.ids.filter((v) => side.get(v) === 0);
  const pairs = () => left().filter((v) => partner.has(v));
  t.chips = () => ({
    label: `Pairs: ${pairs().length}`,
    chips: pairs().map((v) => `${v}–${partner.get(v)}`),
  });
  t.table = () =>
    g.ids.map((v) => ({
      node: v,
      value: side.has(v) ? (side.get(v) ? 'right' : 'left') : '–',
      parent: partner.get(v) ?? '–',
      state: partner.has(v) ? 'found' : undefined,
    }));
  for (const s of g.ids) {
    if (side.has(s)) continue;
    side.set(s, 0);
    const queue = [s];
    while (queue.length) {
      const u = queue.shift()!;
      for (const { to: v, edge } of g.neighbours(u)) {
        if (!side.has(v)) {
          side.set(v, side.get(u) ? 0 : 1);
          queue.push(v);
        } else if (side.get(v) === side.get(u)) {
          t.edge.set(edge, 'removed');
          t.result = 'Not bipartite';
          t.snap(
            `${u} and ${v} would have to be on the same side, yet an edge joins them. This graph has no two sides, so this method does not apply.`,
            0,
            { bipartite: false },
          );
          return null;
        }
      }
    }
  }
  for (const v of g.ids) t.node.set(v, side.get(v) ? 'pivot' : 'visited');
  t.snap(
    `Two sides: left {${left().join(', ')}}, right {${g.ids.filter((v) => side.get(v)).join(', ')}}.`,
    0,
    {
      left: left().length,
      right: g.ids.length - left().length,
    },
  );
  const tryMatch = (u: string): boolean => {
    trail.push(u);
    for (const { to: v, edge } of g.neighbours(u)) {
      if (seen.has(v)) continue;
      seen.add(v);
      const taken = partner.get(v);
      t.hot(
        [
          [u, 'active'],
          [v, 'compare'],
        ],
        [[edge, 'active']],
      );
      t.snap(
        taken
          ? `${u} would like ${v}, but ${v} is with ${taken}. Ask ${taken} to find somebody else.`
          : `${u} would like ${v}, and ${v} is free.`,
        taken ? 4 : 3,
        { u, v, partner: taken ?? 'free' },
      );
      if (taken && !tryMatch(taken)) continue;
      const old = pairEdge.get(u);
      if (old) t.edge.delete(old);
      partner.set(u, v);
      partner.set(v, u);
      pairEdge.set(u, edge);
      t.edge.set(edge, 'found');
      t.hot([
        [u, 'found'],
        [v, 'found'],
      ]);
      t.snap(
        `Match ${u} with ${v}${old ? ` – ${u} gave up its old partner for the chain` : ''}.`,
        4,
        {
          pairs: pairs().length,
        },
      );
      trail.pop();
      return true;
    }
    trail.pop();
    t.hot([[u, 'removed']]);
    t.snap(`${u} has no other option left.`, 5, { u });
    return false;
  };
  for (const u of left()) {
    seen = new Set();
    t.hot([[u, 'active']]);
    t.snap(`Look for a partner for ${u}.`, 1, { u });
    tryMatch(u);
  }
  const list = pairs();
  t.result = `Maximum matching: ${list.length} pair${list.length === 1 ? '' : 's'}${list.length ? ' – ' + list.map((v) => `${v}–${partner.get(v)}`).join(', ') : ''}`;
  t.snap(
    `${list.length} pair${list.length === 1 ? '' : 's'}. No chain of switches can add another one, so this is the maximum. Cost: O(V · E).`,
    6,
    { pairs: list.length },
  );
  return partner;
}
