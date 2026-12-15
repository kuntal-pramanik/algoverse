import { Injectable } from '@angular/core';
import { GraphPreset, GraphPresetEdge } from '../../../data/mocks/graphs';
import { circleLayout } from '../../../shared/geometry/tree-layout';
import { moreIncompatibility } from './graph-engine-more';

export const CUSTOM_PRESET_ID = 'custom';
export const MAX_CUSTOM_NODES = 14;

export type ParseResult =
  | { readonly ok: true; readonly preset: GraphPreset }
  | { readonly ok: false; readonly error: string };

const ENTRY =
  /^([A-Za-z0-9]{1,4})\s*(->|-|>)\s*([A-Za-z0-9]{1,4})(?:\s*[:=]?\s*(-?\d+(?:\.\d+)?))?$/;

/**
 * Parses an edge list such as `A-B 4, B-C 2, A-C 7` (undirected) or
 * `A>B 3; B>C -1` (directed). Weights are optional (default 1).
 */
@Injectable({ providedIn: 'root' })
export class GraphParser {
  parse(text: string): ParseResult {
    const entries = text
      .split(/[,;\n]+/)
      .map((e) => e.trim())
      .filter(Boolean);
    if (!entries.length) {
      return { ok: false, error: 'Type at least one edge, for example: A-B 4, B-C 2, A-C 7' };
    }

    const order: string[] = [];
    const edges: GraphPresetEdge[] = [];
    const seen = new Set<string>();
    let directed: boolean | null = null;
    let weighted = false;

    for (const raw of entries) {
      const m = ENTRY.exec(raw);
      if (!m) {
        return {
          ok: false,
          error: `"${raw}" is not an edge. Write it as "A-B 4" (two-way) or "A>B 4" (one-way); the weight is optional.`,
        };
      }
      const [, from, op, to, w] = m;
      const isDirected = op !== '-';
      if (directed === null) directed = isDirected;
      else if (directed !== isDirected) {
        return {
          ok: false,
          error:
            'Mixing "-" and ">" is not supported – use "-" for every edge (undirected) or ">" for every edge (directed).',
        };
      }
      if (from.toUpperCase() === to.toUpperCase()) {
        return {
          ok: false,
          error: `"${raw}" connects ${from.toUpperCase()} to itself – self-loops are not allowed.`,
        };
      }
      const a = from.toUpperCase();
      const b = to.toUpperCase();
      const key = directed ? `${a}>${b}` : [a, b].sort().join('-');
      if (seen.has(key))
        return { ok: false, error: `The edge ${a}${directed ? '>' : '-'}${b} appears twice.` };
      seen.add(key);
      for (const v of [a, b]) if (!order.includes(v)) order.push(v);
      if (order.length > MAX_CUSTOM_NODES) {
        return {
          ok: false,
          error: `Keep it to ${MAX_CUSTOM_NODES} vertices or fewer so the picture stays readable.`,
        };
      }
      let weight = 1;
      if (w !== undefined) {
        weighted = true;
        weight = Math.round(Number(w));
        if (Math.abs(weight) > 999)
          return {
            ok: false,
            error: `Weight ${w} is too large – use values between −999 and 999.`,
          };
      }
      edges.push({ from: a, to: b, w: weight });
    }

    const n = order.length;
    const r = Math.max(110, 34 * n);
    const pts = circleLayout(n, r + 40, r + 40, r);
    return {
      ok: true,
      preset: {
        id: CUSTOM_PRESET_ID,
        name: 'Your graph',
        description: `${n} vertices, ${edges.length} ${directed ? 'directed' : 'undirected'} edges.`,
        directed: !!directed,
        weighted,
        start: order[0],
        algorithms: [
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
        ],
        nodes: order.map((id, i) => ({ id, x: pts[i].x, y: pts[i].y })),
        edges,
      },
    };
  }

  /** Inverse of `parse` – used to prefill the editor from a preset. */
  format(preset: GraphPreset): string {
    const op = preset.directed ? '>' : '-';
    return preset.edges
      .map((e) => `${e.from}${op}${e.to}${preset.weighted ? ' ' + (e.w ?? 1) : ''}`)
      .join(', ');
  }
}

/** Why an algorithm cannot run on a graph (null = fine). */
export function incompatibility(algorithm: string, preset: GraphPreset): string | null {
  const hasNegative = preset.edges.some((e) => (e.w ?? 1) < 0);
  switch (algorithm) {
    case 'prim':
    case 'kruskal':
      return preset.directed
        ? 'Spanning trees need an undirected graph – write edges with "-" instead of ">".'
        : null;
    case 'topological-sort':
      return preset.directed
        ? null
        : 'Topological sort needs a directed graph – write edges with ">" (e.g. A>B).';
    case 'scc':
      return preset.directed
        ? null
        : 'Strongly connected components are about one-way arrows – write edges with ">" (e.g. A>B).';
    case 'connected-components':
    case 'bipartite':
    case 'articulation':
      return preset.directed
        ? 'This algorithm works on undirected graphs – write edges with "-" (e.g. A-B).'
        : null;
    case 'max-flow':
      if (!preset.directed)
        return 'Flow runs one way through pipes – write edges with ">" and a capacity, e.g. S>A 10.';
      return hasNegative ? 'Capacities cannot be negative.' : null;
    case 'floyd-warshall':
      return !preset.directed && hasNegative
        ? 'An undirected negative edge is a negative cycle by itself – make the graph directed.'
        : null;
    case 'dijkstra':
      return hasNegative
        ? 'Dijkstra cannot handle negative weights – try Bellman-Ford for this graph.'
        : null;
    case 'bellman-ford':
      return !preset.directed && hasNegative
        ? 'An undirected negative edge is a negative cycle by itself – make the graph directed.'
        : null;
    default:
      return moreIncompatibility(algorithm, preset);
  }
}
