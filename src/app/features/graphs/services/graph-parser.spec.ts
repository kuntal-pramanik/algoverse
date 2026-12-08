import { TestBed } from '@angular/core/testing';
import { GRAPH_PRESETS } from '../../../data/mocks/graphs';
import { GraphParser, incompatibility } from './graph-parser';

describe('GraphParser', () => {
  let parser: GraphParser;
  beforeEach(() => (parser = TestBed.inject(GraphParser)));

  it('parses undirected weighted edge lists with a circle layout', () => {
    const r = parser.parse('A-B 4, b-c 2; A-C 7');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.preset.directed).toBe(false);
    expect(r.preset.weighted).toBe(true);
    expect(r.preset.nodes.map((n) => n.id)).toEqual(['A', 'B', 'C']);
    expect(r.preset.edges[1]).toEqual({ from: 'B', to: 'C', w: 2 });
    expect(new Set(r.preset.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(3);
  });

  it('parses directed, unweighted and negative edges', () => {
    const r = parser.parse('A>B, B->C -3');
    expect(r.ok && r.preset.directed).toBe(true);
    if (r.ok) expect(r.preset.edges.map((e) => e.w)).toEqual([1, -3]);
  });

  it('reports friendly errors', () => {
    const err = (t: string) => {
      const r = parser.parse(t);
      return r.ok ? '' : r.error;
    };
    expect(err('')).toMatch(/at least one edge/);
    expect(err('A B')).toMatch(/not an edge/);
    expect(err('A-B, B>C')).toMatch(/Mixing/);
    expect(err('A-A 2')).toMatch(/itself/);
    expect(err('A-B 1, B-A 2')).toMatch(/twice/);
  });

  it('round-trips presets through format', () => {
    const p = GRAPH_PRESETS[1];
    const r = parser.parse(parser.format(p));
    expect(r.ok && r.preset.edges.length).toBe(p.edges.length);
  });

  it('explains algorithm incompatibilities', () => {
    const directed = GRAPH_PRESETS.find((p) => p.id === 'directed')!;
    const undirected = GRAPH_PRESETS.find((p) => p.id === 'city')!;
    expect(incompatibility('prim', directed)).toMatch(/undirected/);
    expect(incompatibility('topological-sort', undirected)).toMatch(/directed/);
    expect(
      incompatibility(
        'dijkstra',
        GRAPH_PRESETS.find((p) => p.id === 'negative-edge')!,
      ),
    ).toMatch(/Bellman-Ford/);
    expect(incompatibility('bfs', directed)).toBeNull();
  });
});
