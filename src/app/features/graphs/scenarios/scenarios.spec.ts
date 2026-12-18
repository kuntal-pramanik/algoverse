import { GRAPH_PRESETS } from '../../../data/mocks/graphs';
import { defaultsOf } from '../../../layout/scenario-page/scenario';
import { executeLab } from '../../../shared/sandbox/lab-exec';
import { PathAlgorithmId } from '../models/pathfinding';
import { PathfindingEngine } from '../services/pathfinding-engine';
import { GRAPH_PRACTICE, GraphOrderExercise } from './graph-practice';
import { GRAPH_RACE } from './graph-race';
import { GRAPH_SANDBOX, describeOrder, readNet } from './graph-sandbox';
import { PATH_RACE, raceGrid } from './path-race';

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
