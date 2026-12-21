import { TestBed } from '@angular/core/testing';
import { GRAPH_PRESETS, GraphPreset } from '../../../data/mocks/graphs';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { GraphEngine } from './graph-engine';
import { MORE_INFO, MoreGraphAlgorithmId, moreIncompatibility } from './graph-engine-more';

const preset = (id: string): GraphPreset => GRAPH_PRESETS.find((p) => p.id === id)!;

function randomGraph(seed: number, directed: boolean, weights: number[]): GraphPreset {
  const rand = seededRandom(seed);
  const names = 'ABCDEF'.split('');
  const edges: { from: string; to: string; w: number }[] = [];
  for (const [i, from] of names.entries())
    for (const [j, to] of names.entries())
      if ((directed ? i !== j : i < j) && rand() < 0.35)
        edges.push({ from, to, w: weights[randomInt(rand, 0, weights.length - 1)] });
  return {
    ...preset('social'),
    directed,
    weighted: true,
    edges,
    nodes: names.map((id) => ({ id, x: 0, y: 0 })),
  };
}

describe('GraphEngine – Tarjan, Euler path, 0-1 BFS, matching', () => {
  let engine: GraphEngine;
  beforeEach(() => (engine = TestBed.inject(GraphEngine)));
  const last = (id: MoreGraphAlgorithmId, g: GraphPreset, target: string | null = null) =>
    engine.generate(id, g, g.start, target).at(-1)!;
  const groups = (result: string) =>
    result
      .split(': ')[1]
      .split(' ')
      .map((s) => s.replace(/[{}]/g, '').split(',').sort().join(''))
      .sort();

  it('Tarjan finds the same components as Kosaraju', () => {
    const graphs = [preset('scc'), preset('dag'), preset('directed')];
    for (let s = 1; s <= 25; s++) graphs.push(randomGraph(s, true, [1]));
    for (const g of graphs)
      expect(groups(last('tarjan-scc', g).state.result!)).toEqual(
        groups(engine.generate('scc', g).at(-1)!.state.result!),
      );
  });

  it('Euler path uses every edge exactly once, or explains why it cannot', () => {
    let found = 0;
    const graphs = [preset('house'), preset('social')];
    for (let s = 1; s <= 120; s++) graphs.push(randomGraph(s, s % 2 === 0, [1]));
    for (const g of graphs) {
      const { result } = last('euler-path', g).state;
      const deg = new Map<string, number>();
      for (const e of g.edges) {
        deg.set(e.from, (deg.get(e.from) ?? 0) + 1);
        deg.set(e.to, (deg.get(e.to) ?? 0) + (g.directed ? -1 : 1));
      }
      const uneven = [...deg.values()].filter((d) => (g.directed ? d !== 0 : d % 2 !== 0));
      if (result === 'No Euler path') {
        // only allowed when the degrees forbid it or the graph is in pieces
        if (uneven.length === 0 && g.edges.length) {
          const reach = new Set([g.edges[0].from]);
          for (let i = 0; i < 6; i++)
            for (const e of g.edges)
              if (reach.has(e.from) || reach.has(e.to)) reach.add(e.from).add(e.to);
          expect(g.edges.every((e) => reach.has(e.from))).toBe(false);
        }
        continue;
      }
      found++;
      const walk = result!.split(': ')[1].split(' → ');
      const key = (a: string, b: string) => (g.directed ? a + b : [a, b].sort().join(''));
      const steps = walk.slice(1).map((v, i) => key(walk[i], v));
      expect(steps.sort()).toEqual(g.edges.map((e) => key(e.from, e.to)).sort());
    }
    expect(last('euler-path', preset('house')).state.result).toMatch(/^Euler path/);
    expect(found).toBeGreaterThan(5);
  });

  it('0-1 BFS gives the same distances as Dijkstra', () => {
    const graphs = [preset('toll')];
    for (let s = 1; s <= 30; s++) graphs.push(randomGraph(s, s % 2 === 0, [0, 1]));
    const values = (f: { state: { table: readonly { value: string }[] } }) =>
      f.state.table.map((r) => r.value);
    for (const g of graphs)
      expect(values(last('zero-one-bfs', g))).toEqual(
        values(engine.generate('dijkstra', g, g.start).at(-1)!),
      );
    expect(last('zero-one-bfs', preset('toll'), 'H').note).toContain('H');
  });

  it('matching is as large as brute force allows', () => {
    const rand = seededRandom(7);
    for (let round = 0; round < 30; round++) {
      const edges = ['A', 'B', 'C', 'D'].flatMap((from) =>
        ['W', 'X', 'Y', 'Z'].filter(() => rand() < 0.4).map((to) => ({ from, to })),
      );
      if (!edges.length) continue;
      const nodes = [...new Set(edges.flatMap((e) => [e.from, e.to]))].map((id) => ({
        id,
        x: 0,
        y: 0,
      }));
      const most = (rest: typeof edges): number =>
        rest.length
          ? Math.max(
              most(rest.slice(1)),
              1 + most(rest.filter((e) => e.from !== rest[0].from && e.to !== rest[0].to)),
            )
          : 0;
      const g = { ...preset('bipartite'), edges, nodes };
      expect(last('bipartite-matching', g).vars!['pairs']).toBe(most(edges));
    }
    expect(last('bipartite-matching', preset('jobs')).vars!['pairs']).toBe(4);
    expect(last('bipartite-matching', preset('social')).state.result).toBe('Not bipartite');
  });

  it('tells which graphs do not fit', () => {
    expect(moreIncompatibility('tarjan-scc', preset('social'))).toMatch(/one-way/);
    expect(moreIncompatibility('bipartite-matching', preset('dag'))).toMatch(/undirected/);
    expect(moreIncompatibility('zero-one-bfs', preset('city'))).toMatch(/0 or 1/);
    expect(moreIncompatibility('zero-one-bfs', preset('toll'))).toBeNull();
  });

  it('opens with a goal and keeps lines within the pseudocode', () => {
    for (const id of Object.keys(MORE_INFO) as MoreGraphAlgorithmId[])
      for (const g of GRAPH_PRESETS.filter((p) => p.algorithms.includes(id))) {
        const frames = engine.generate(id, g);
        expect(frames[0].note).toMatch(/^Goal/);
        expect(frames.at(-1)!.state.result).toBeTruthy();
        for (const f of frames) expect(f.line ?? -1).toBeLessThan(MORE_INFO[id].pseudocode.length);
      }
  });
});
