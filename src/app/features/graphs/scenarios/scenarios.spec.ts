import { GRAPH_PRESETS } from '../../../data/mocks/graphs';
import { AlgorithmScenario, defaultsOf } from '../../../layout/scenario-page/scenario';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { executeLab } from '../../../shared/sandbox/lab-exec';
import { PathAlgorithmId } from '../models/pathfinding';
import { PathfindingEngine } from '../services/pathfinding-engine';
import { GRAPH_PRACTICE, GraphOrderExercise } from './graph-practice';
import { GRAPH_RACE } from './graph-race';
import { GRAPH_SANDBOX, describeOrder, readNet } from './graph-sandbox';
import { PATH_RACE, raceGrid } from './path-race';
import { num } from './edge-list';
import { HUNGARIAN, bruteForceAssignment, coverZeros } from './hungarian';
import { JOHNSON, floydWarshall, readWeightedGraph } from './johnson';
import { MIN_COST_FLOW, minCostFlow, readFlowNetwork } from './min-cost-flow';
import { CutEdge, MIN_CUT, exactMinCut, groupsOf, kargerTrial, readCutGraph } from './min-cut';

const preset = (id: string) => GRAPH_PRESETS.find((p) => p.id === id)!;

describe('graph race, practice and sandbox', () => {
  it('path race reports what each search explored on the same grid', () => {
    const v = { ...defaultsOf(PATH_RACE), layout: 'maze', seed: '5' };
    const last = PATH_RACE.run(v).at(-1)!;
    const engine = new PathfindingEngine();
    const cells = (id: PathAlgorithmId) => engine.search(id, raceGrid('maze', 5)).expansions.length;
    expect(last.vars!['Dijkstra: explored']).toBe(cells('dijkstra'));
    expect(last.vars!['A*: explored']).toBe(cells('astar'));
    expect(last.vars!['A*: path cost']).toBe(last.vars!['Dijkstra: path cost']);
    expect(last.state.lanes!.every((l) => l.done)).toBe(true);
  });

  it('graph race runs all pairs', () => {
    const options = GRAPH_RACE.fields[0].options!.map((o) => o.id);
    for (const left of options)
      expect(
        GRAPH_RACE.run({ ...defaultsOf(GRAPH_RACE), left, right: 'bfs' }).length,
      ).toBeGreaterThan(5);
  });

  it('practice accepts every order the algorithm allows and explains the others', () => {
    const bfs = new GraphOrderExercise('bfs', preset('social'), 'A');
    expect(bfs.allowed().sort()).toEqual(['B', 'C']);
    expect(bfs.answer('D').note).toContain('not connected');
    expect(bfs.answer('C').note).toContain('B would have been fine too');
    expect(bfs.allowed()).toEqual(['B']);
    const dfs = new GraphOrderExercise('dfs', preset('social'), 'A');
    dfs.answer('b');
    expect(dfs.allowed().sort()).toEqual(['D', 'E']);
    expect(dfs.answer('C').right).toBe(false);

    const dij = new GraphOrderExercise('dijkstra', preset('city'), 'A');
    const order = ['A'];
    while (dij.question()) {
      order.push(dij.solution());
      dij.answer(dij.solution());
    }
    expect(order.join('')).toBe('ACBDHFEG');
    const topo = new GraphOrderExercise('topological-sort', preset('dag'), 'A');
    expect(topo.answer('D').note).toContain('A and B must come before D');
    expect(() =>
      GRAPH_PRACTICE.create({ task: 'topological-sort', graph: 'city', start: 'A' }),
    ).toThrow(/arrows/);
  });

  it('sandbox judges complete, repeated and missing visits', () => {
    const v = defaultsOf(GRAPH_SANDBOX);
    const run = (code: string) =>
      GRAPH_SANDBOX.frames(v, executeLab(code, GRAPH_SANDBOX.prepare(v), 500)).at(-1)!;
    const starter = (id: string) => GRAPH_SANDBOX.starters.find((s) => s.id === id)!.code;
    expect(run(starter('bfs')).note).toContain('breadth-first order');
    expect(run(starter('dfs')).note).toContain('depth-first order');
    expect(run(starter('cheapest')).vars!['ok']).toBe(true);
    expect(run(starter('bug')).note).toContain('too many');
    expect(run('visit(start);').note).toContain('never visited');
    expect(run('visit("Q");').note).toContain('no vertex');
    const net = readNet({ edges: 'A-B, B-C', start: 'A' });
    expect(describeOrder(['A', 'B', 'C'], net)).toContain('both');
    expect(describeOrder(['A', 'C', 'B'], net)).toContain('neither');
    expect(() => readNet({ edges: 'A>B', start: 'A' })).toThrow(/not an edge/);
  });
});

describe('min cut, Hungarian, min-cost flow and Johnson', () => {
  const summary = (s: AlgorithmScenario, values: Record<string, string> = {}) =>
    s.run({ ...defaultsOf(s), ...values }).at(-1)!.vars!;

  it("Karger's best cut matches the exact minimum when given enough trials", () => {
    expect(summary(MIN_CUT)['exact']).toBe(2);
    expect(summary(MIN_CUT)['best']).toBe(2);
    for (let seed = 1; seed <= 12; seed++) {
      const v = MIN_CUT.random(seededRandom(seed * 31), defaultsOf(MIN_CUT));
      const { names, edges } = readCutGraph(v['edges']);
      const exact = exactMinCut(names, edges);
      const out = summary(MIN_CUT, { ...v, trials: '30' });
      expect(out['exact']).toBe(exact);
      expect(out['best']).toBeGreaterThanOrEqual(exact);
      // every trial yields a real cut: two non-empty groups covering all vertices
      const trial = kargerTrial(names, edges, seededRandom(seed));
      const groups = groupsOf(trial.groupOf);
      expect(groups.length).toBe(2);
      expect(groups.join('').length).toBe(names.join('').length);
      expect(trial.cut).toBeGreaterThanOrEqual(exact);
    }
    expect(
      exactMinCut(
        ...(Object.values(readCutGraph('A-B 3, B-C 3, C-A 3, C-D')) as [string[], CutEdge[]]),
      ),
    ).toBe(1);
    expect(() => MIN_CUT.run({ ...defaultsOf(MIN_CUT), edges: 'A-B, C-D' })).toThrow(/Connect/);
    expect(() => MIN_CUT.run({ ...defaultsOf(MIN_CUT), edges: 'A-B, B-A' })).toThrow(/twice/);
  });

  it('Hungarian assignments cost the same as trying every permutation', () => {
    expect(summary(HUNGARIAN)['total']).toBe(140);
    for (let seed = 1; seed <= 40; seed++) {
      const rand = seededRandom(seed * 13);
      const n = 2 + (seed % 5);
      const m = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => randomInt(rand, 0, 30)),
      );
      const text = m.map((r) => r.join(' ')).join('; ');
      expect(summary(HUNGARIAN, { matrix: text })['total'], text).toBe(bruteForceAssignment(m));
      const neg = m.map((r) => r.map((x) => -x));
      expect(summary(HUNGARIAN, { matrix: text, goal: 'max' })['total'], text).toBe(
        -bruteForceAssignment(neg),
      );
    }
    expect(
      coverZeros([
        [0, 0],
        [0, 5],
      ]).cols.filter(Boolean).length +
        coverZeros([
          [0, 0],
          [0, 5],
        ]).rows.filter(Boolean).length,
    ).toBe(2);
    expect(() => HUNGARIAN.run({ ...defaultsOf(HUNGARIAN), matrix: '1 2; 3' })).toThrow(/needs 2/);
  });

  it('min-cost flow ends with a feasible flow and no negative cycle in the residual graph', () => {
    expect(summary(MIN_COST_FLOW)).toMatchObject({ flow: 6, cost: 30, paths: 3 });
    expect(summary(MIN_COST_FLOW, { demand: '9' })['flow']).toBe(6);
    for (let seed = 1; seed <= 30; seed++) {
      const v = MIN_COST_FLOW.random(seededRandom(seed * 17), defaultsOf(MIN_COST_FLOW));
      const { names, edges, s, t, demand } = readFlowNetwork(v);
      const r = minCostFlow(names, edges, s, t, demand);
      // capacities and conservation
      const net = new Map(names.map((x) => [x, 0]));
      edges.forEach((e, i) => {
        expect(r.flow[i]).toBeGreaterThanOrEqual(0);
        expect(r.flow[i]).toBeLessThanOrEqual(e.cap);
        net.set(e.from, net.get(e.from)! - r.flow[i]);
        net.set(e.to, net.get(e.to)! + r.flow[i]);
      });
      for (const x of names) expect(net.get(x)).toBe(x === s ? -r.value : x === t ? r.value : 0);
      expect(r.cost).toBe(edges.reduce((sum, e, i) => sum + e.cost * r.flow[i], 0));
      if (r.value < demand) expect(r.stuck).toBeDefined();
      // optimal ⇔ no negative-cost cycle with free room (Floyd-Warshall on the residual graph)
      const arcs = edges.flatMap((e, i) => [
        ...(r.flow[i] < e.cap ? [{ from: e.from, to: e.to, w: e.cost }] : []),
        ...(r.flow[i] > 0 ? [{ from: e.to, to: e.from, w: -e.cost }] : []),
      ]);
      expect(floydWarshall(names, arcs), JSON.stringify(v)).not.toBeNull();
      expect(summary(MIN_COST_FLOW, v)['cost']).toBe(r.cost);
    }
    expect(() => MIN_COST_FLOW.run({ ...defaultsOf(MIN_COST_FLOW), sink: 'S' })).toThrow(
      /different/,
    );
    expect(() => MIN_COST_FLOW.run({ ...defaultsOf(MIN_COST_FLOW), edges: 'S>T 4' })).toThrow(
      /cost/,
    );
  });

  it('Johnson gives the same distances as Floyd-Warshall and finds negative cycles', () => {
    const show = (d: number[][]) => d.map((r) => r.map(num).join(' ')).join(' | ');
    expect(summary(JOHNSON)['distances']).toBe(
      '0 1 −3 2 −4 | 3 0 −4 1 −1 | 7 4 0 5 3 | 2 −1 −5 0 −2 | 8 5 1 6 0',
    );
    for (let seed = 1; seed <= 40; seed++) {
      const v = JOHNSON.random(seededRandom(seed * 7), defaultsOf(JOHNSON));
      const { names, edges } = readWeightedGraph(v['edges']);
      const fw = floydWarshall(names, edges);
      const out = summary(JOHNSON, v);
      if (fw) expect(out['distances'], v['edges']).toBe(show(fw));
      else expect(out['negative cycle'], v['edges']).toBe('yes');
    }
    expect(summary(JOHNSON, { edges: 'A>B 1, B>C -3, C>A 1, C>D 2' })['negative cycle']).toBe(
      'yes',
    );
    expect(() => JOHNSON.run({ edges: 'A-B 3' })).toThrow(/arrow/);
  });
});
