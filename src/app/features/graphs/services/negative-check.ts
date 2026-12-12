import { GraphPreset } from '../../../data/mocks/graphs';

export interface NegativeCheck {
  /** Distances Dijkstra reports (finished vertices are never revisited). */
  readonly dijkstra: ReadonlyMap<string, number>;
  /** True shortest distances (Bellman-Ford). */
  readonly truth: ReadonlyMap<string, number>;
  /** Vertices where Dijkstra's answer is wrong. */
  readonly wrong: readonly string[];
}

const fmt = (d: number | undefined): string =>
  d === undefined || d === Infinity ? '∞' : String(d);

/** Directed edge list of a preset (undirected edges go both ways). */
function arcs(p: GraphPreset): { from: string; to: string; w: number }[] {
  return p.edges.flatMap((e) => {
    const w = e.w ?? 1;
    const fwd = { from: e.from, to: e.to, w };
    return p.directed ? [fwd] : [fwd, { from: e.to, to: e.from, w }];
  });
}

/**
 * Runs Dijkstra exactly as the visualizer does (a finished vertex is never updated again) and
 * Bellman-Ford, so the "watch it fail" demo can show where negative edges break Dijkstra.
 */
export function checkDijkstra(preset: GraphPreset, start: string): NegativeCheck {
  const ids = preset.nodes.map((n) => n.id);
  const edges = arcs(preset);

  const dist = new Map(ids.map((v) => [v, Infinity]));
  const done = new Set<string>();
  dist.set(start, 0);
  for (;;) {
    let u: string | undefined;
    for (const v of ids) {
      if (
        !done.has(v) &&
        dist.get(v)! < Infinity &&
        (u === undefined || dist.get(v)! < dist.get(u)!)
      )
        u = v;
    }
    if (u === undefined) break;
    done.add(u);
    for (const e of edges) {
      if (e.from !== u || done.has(e.to)) continue;
      const alt = dist.get(u)! + e.w;
      if (alt < dist.get(e.to)!) dist.set(e.to, alt);
    }
  }

  const truth = new Map(ids.map((v) => [v, Infinity]));
  truth.set(start, 0);
  for (let i = 0; i < ids.length - 1; i++) {
    for (const e of edges) {
      const du = truth.get(e.from)!;
      if (du !== Infinity && du + e.w < truth.get(e.to)!) truth.set(e.to, du + e.w);
    }
  }

  const wrong = ids.filter((v) => dist.get(v) !== truth.get(v));
  return { dijkstra: dist, truth, wrong };
}

/** One-sentence verdict comparing Dijkstra with the true distances. */
export function describeCheck(check: NegativeCheck): string {
  const list = (m: ReadonlyMap<string, number>) =>
    [...m].map(([v, d]) => `${v}=${fmt(d)}`).join(', ');
  if (!check.wrong.length)
    return `Reality check: Bellman-Ford agrees with every distance (${list(check.truth)}) – this time the negative edge did not fool Dijkstra.`;
  const fixes = check.wrong
    .map((v) => `${v} is ${fmt(check.truth.get(v))}, not ${fmt(check.dijkstra.get(v))}`)
    .join('; ');
  return `Reality check with Bellman-Ford: ${fixes}. Dijkstra finalised ${check.wrong.length > 1 ? 'these vertices' : 'this vertex'} before it reached the negative edge and never looked back – that is why Dijkstra requires non-negative weights.`;
}
