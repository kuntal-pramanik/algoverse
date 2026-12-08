import { TestBed } from '@angular/core/testing';
import { GRAPH_PRESETS, GraphPreset } from '../../../data/mocks/graphs';
import { GraphEngine } from './graph-engine';

const preset = (id: string): GraphPreset => GRAPH_PRESETS.find((p) => p.id === id)!;

/** Undirected adjacency for brute-force checks. */
function adjacency(p: GraphPreset, skipNode?: string, skipEdge?: number): Map<string, string[]> {
  const adj = new Map<string, string[]>(
    p.nodes.filter((n) => n.id !== skipNode).map((n) => [n.id, []]),
  );
  p.edges.forEach((e, i) => {
    if (i === skipEdge || e.from === skipNode || e.to === skipNode) return;
    adj.get(e.from)!.push(e.to);
    if (!p.directed) adj.get(e.to)!.push(e.from);
  });
  return adj;
}

function componentCount(adj: Map<string, string[]>): number {
  const seen = new Set<string>();
  let c = 0;
  for (const v of adj.keys()) {
    if (seen.has(v)) continue;
    c++;
    const stack = [v];
    seen.add(v);
    while (stack.length)
      for (const w of adj.get(stack.pop()!)!)
        if (!seen.has(w)) {
          seen.add(w);
          stack.push(w);
        }
  }
  return c;
}

function reach(adj: Map<string, string[]>, s: string): Set<string> {
  const seen = new Set([s]);
  const stack = [s];
  while (stack.length)
    for (const w of adj.get(stack.pop()!)!)
      if (!seen.has(w)) {
        seen.add(w);
        stack.push(w);
      }
  return seen;
}

describe('GraphEngine – advanced algorithms', () => {
  let engine: GraphEngine;
  beforeEach(() => (engine = TestBed.inject(GraphEngine)));

  const last = (
    id: Parameters<GraphEngine['generate']>[0],
    p: string,
    s?: string,
    t?: string | null,
  ) => engine.generate(id, preset(p), s ?? preset(p).start, t ?? null).at(-1)!;

  it('connected components matches a brute-force count', () => {
    for (const p of ['islands', 'social', 'bridges']) {
      const result = last('connected-components', p).state.result!;
      const n = componentCount(adjacency(preset(p)));
      expect(result.startsWith(`${n} connected component`)).toBe(true);
    }
    expect(last('connected-components', 'islands').state.result).toMatch(/^4 connected components/);
  });

  it('cycle detection: finds cycles and accepts DAGs / forests', () => {
    expect(last('cycle-detection', 'dag').state.result).toMatch(/No cycle/);
    expect(last('cycle-detection', 'directed').state.result).toMatch(/Cycle found/);
    expect(last('cycle-detection', 'social').state.result).toMatch(/Cycle found/);
    expect(last('cycle-detection', 'bipartite').state.result).toMatch(/Cycle found/);
  });

  it('bipartite: accepts the student/club graph and rejects an odd cycle', () => {
    const ok = last('bipartite', 'bipartite').state.result!;
    expect(ok).toMatch(/^Bipartite/);
    // every edge crosses sides
    const sides = ok
      .replace('Bipartite: ', '')
      .split(' | ')
      .map((s) => s.replace(/[{}]/g, '').split(','));
    for (const e of preset('bipartite').edges)
      expect(sides[0].includes(e.from)).not.toBe(sides[0].includes(e.to));
    expect(last('bipartite', 'social').state.result).toMatch(/^Not bipartite/);
  });

  it('Floyd-Warshall matrix equals single-source shortest paths from every vertex', () => {
    for (const id of ['floyd', 'city', 'directed']) {
      const p = preset(id);
      const m = last('floyd-warshall', id).state.matrix!;
      for (const [i, s] of p.nodes.map((n) => n.id).entries()) {
        const d: Record<string, number> = Object.fromEntries(p.nodes.map((n) => [n.id, Infinity]));
        d[s] = 0;
        const arcs = p.edges.flatMap((e) =>
          p.directed ? [e] : [e, { from: e.to, to: e.from, w: e.w }],
        );
        for (const _round of p.nodes)
          for (const a of arcs)
            if (d[a.from] + (a.w ?? 1) < d[a.to]) d[a.to] = d[a.from] + (a.w ?? 1);
        m.headers.forEach((h, j) =>
          expect(m.rows[i][j].value).toBe(d[h] === Infinity ? '∞' : String(d[h])),
        );
      }
    }
  });

  it('Kosaraju finds the strongly connected sets', () => {
    const result = last('scc', 'scc').state.result!;
    expect(result).toMatch(/^3 strongly connected/);
    const sets = result
      .split(': ')[1]
      .split(' ')
      .map((s) => s.replace(/[{}]/g, '').split(',').sort().join(''));
    expect(sets.sort()).toEqual(['ABC', 'DEF', 'GH']);
    // DAG: every vertex alone
    expect(last('scc', 'dag').state.result).toMatch(/^8 strongly connected/);
  });

  it('articulation points and bridges match brute-force removal', () => {
    for (const id of ['bridges', 'social', 'mesh']) {
      const p = preset(id);
      const base = componentCount(adjacency(p));
      const result = last('articulation', id).state.result!;
      const cuts = p.nodes.map((n) => n.id).filter((v) => componentCount(adjacency(p, v)) > base);
      const bridges = p.edges.filter((_, i) => componentCount(adjacency(p, undefined, i)) > base);
      for (const v of cuts) expect(result).toContain(v);
      if (!cuts.length && !bridges.length) expect(result).toMatch(/No bridges/);
      else {
        const listed = result
          .split('Articulation points: ')[1]
          .split(', ')
          .filter((x) => x !== 'none');
        expect(listed.sort()).toEqual([...cuts].sort());
        const bridgeText = result.split(' · ')[0];
        for (const b of bridges)
          expect(
            bridgeText.includes(`${b.from}–${b.to}`) || bridgeText.includes(`${b.to}–${b.from}`),
          ).toBe(true);
        expect(
          bridgeText === 'Bridges: none'
            ? 0
            : bridgeText.replace('Bridges: ', '').split(', ').length,
        ).toBe(bridges.length);
      }
    }
  });

  it('max flow equals the min cut (classic network = 23)', () => {
    const final = last('max-flow', 'flow', 'S', 'T').state;
    expect(final.result).toBe('Max flow 23 = min cut 23');
    // flow conservation and capacity on the final labels
    const p = preset('flow');
    const net = new Map<string, number>(p.nodes.map((n) => [n.id, 0]));
    p.edges.forEach((e, i) => {
      const [f, c] = final.edgeLabels![`e${i}`].split('/').map(Number);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(c);
      net.set(e.from, net.get(e.from)! - f);
      net.set(e.to, net.get(e.to)! + f);
    });
    for (const [v, n] of net) if (v !== 'S' && v !== 'T') expect(n).toBe(0);
    expect(net.get('T')).toBe(23);
    // with a different sink the source can still only reach what exists
    expect(last('max-flow', 'flow', 'S', 'A').state.result).toMatch(
      /^Max flow (\d+) = min cut \1$/,
    );
    void reach;
  });

  it('every new algorithm opens with a goal and ends with a result', () => {
    const cases: [Parameters<GraphEngine['generate']>[0], string][] = [
      ['connected-components', 'islands'],
      ['cycle-detection', 'directed'],
      ['bipartite', 'bipartite'],
      ['floyd-warshall', 'floyd'],
      ['scc', 'scc'],
      ['articulation', 'bridges'],
      ['max-flow', 'flow'],
    ];
    for (const [id, p] of cases) {
      const frames = engine.generate(id, preset(p));
      expect(frames[0].note).toMatch(/^Goal/);
      expect(frames.at(-1)!.state.result).toBeTruthy();
      const lines = engine.info(id).pseudocode.length;
      for (const f of frames) {
        expect(f.note.length).toBeGreaterThan(10);
        expect(f.line ?? -1).toBeLessThan(lines);
      }
    }
  });
});
