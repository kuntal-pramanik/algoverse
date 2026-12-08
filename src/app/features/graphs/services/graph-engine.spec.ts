import { TestBed } from '@angular/core/testing';
import { GRAPH_PRESETS, GraphPreset } from '../../../data/mocks/graphs';
import { GRAPH_ALGORITHMS, GraphAlgorithmId } from '../models/graph';
import { GraphEngine } from './graph-engine';

const preset = (id: string): GraphPreset => GRAPH_PRESETS.find((p) => p.id === id)!;

/** Reference shortest distances (Bellman-Ford style relaxation). */
function reference(p: GraphPreset, s: string): Record<string, number> {
  const d: Record<string, number> = Object.fromEntries(p.nodes.map((n) => [n.id, Infinity]));
  d[s] = 0;
  const arcs = p.edges.flatMap((e) => (p.directed ? [e] : [e, { from: e.to, to: e.from, w: e.w }]));
  for (const _round of p.nodes) {
    for (const a of arcs) if (d[a.from] + (a.w ?? 1) < d[a.to]) d[a.to] = d[a.from] + (a.w ?? 1);
  }
  return d;
}

describe('GraphEngine', () => {
  let engine: GraphEngine;
  beforeEach(() => (engine = TestBed.inject(GraphEngine)));

  it('every algorithm produces valid frames with an intro and a summary', () => {
    for (const id of GRAPH_ALGORITHMS) {
      const p = preset(GRAPH_PRESETS.find((x) => x.algorithms.includes(id))!.id);
      const frames = engine.generate(id, p);
      expect(frames.length).toBeGreaterThan(3);
      expect(frames[0].note).toMatch(/Goal/);
      const lines = engine.info(id).pseudocode.length;
      for (const f of frames) {
        expect(f.note.length).toBeGreaterThan(10);
        expect(f.line ?? -1).toBeLessThan(lines);
      }
      expect(frames.at(-1)!.state.result).toBeTruthy();
    }
  });

  it('BFS visits in level order', () => {
    const last = engine.generate('bfs', preset('social'), 'A').at(-1)!;
    expect(last.state.chips?.chips).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']);
    const dist = Object.fromEntries(last.state.table.map((r) => [r.node, r.value]));
    expect(dist['H']).toBe('3');
    expect(dist['I']).toBe('3');
  });

  it('DFS goes deep first', () => {
    const last = engine.generate('dfs', preset('social'), 'A').at(-1)!;
    expect(last.state.chips?.chips.slice(0, 4)).toEqual(['A', 'B', 'D', 'H']);
  });

  for (const id of ['city', 'mesh', 'directed', 'dag']) {
    it(`Dijkstra matches reference distances on ${id}`, () => {
      const p = preset(id);
      const last = engine.generate('dijkstra', p, p.start).at(-1)!;
      const ref = reference(p, p.start);
      for (const row of last.state.table) {
        expect(row.value).toBe(ref[row.node] === Infinity ? '∞' : String(ref[row.node]));
      }
    });
  }

  it('Bellman-Ford handles negative edges and detects negative cycles', () => {
    const p = preset('negative-edge');
    const last = engine.generate('bellman-ford', p, 'S').at(-1)!;
    const ref = reference(p, 'S');
    for (const row of last.state.table) expect(row.value).toBe(String(ref[row.node]));
    const cyc = engine.generate('bellman-ford', preset('negative-cycle'), 'A').at(-1)!;
    expect(cyc.state.result).toMatch(/Negative cycle/);
    expect(cyc.vars?.['negativeCycle']).toBe(true);
  });

  it('Prim and Kruskal agree on the MST weight', () => {
    for (const id of ['mesh', 'city']) {
      const prim = engine.generate('prim', preset(id)).at(-1)!;
      const kruskal = engine.generate('kruskal', preset(id)).at(-1)!;
      expect(prim.vars?.['total']).toBe(kruskal.vars?.['total']);
      expect(prim.vars?.['edges']).toBe(preset(id).nodes.length - 1);
    }
    expect(engine.generate('kruskal', preset('mesh')).at(-1)!.vars?.['total']).toBe(28);
  });

  it('topological sort produces a valid order or reports a cycle', () => {
    const p = preset('dag');
    const order = engine.generate('topological-sort', p).at(-1)!.state.chips!.chips;
    expect(order.length).toBe(p.nodes.length);
    for (const e of p.edges) expect(order.indexOf(e.from)).toBeLessThan(order.indexOf(e.to));
    const cyc = engine.generate('topological-sort', preset('directed')).at(-1)!;
    expect(cyc.vars?.['cycle']).toBe(true);
  });

  it('highlights the shortest route to a target', () => {
    const p = preset('city');
    const last = engine.generate('dijkstra', p, 'A', 'G').at(-1)!;
    expect(last.vars?.['cost']).toBe(reference(p, 'A')['G']);
    expect(last.state.nodes['A']).toBe('found');
    expect(last.state.nodes['G']).toBe('found');
    expect(last.note).toMatch(/parent pointers/);
  });

  it('uses the first vertex when the start is unknown', () => {
    const frames = engine.generate('bfs' as GraphAlgorithmId, preset('social'), 'ZZ');
    expect(frames.at(-1)!.state.chips?.chips[0]).toBe('A');
  });
});
