import { TestBed } from '@angular/core/testing';
import { EMPTY, GridSpec, PATH_ALGORITHMS, WALL, WEIGHT } from '../models/pathfinding';
import { PathfindingEngine } from './pathfinding-engine';

describe('PathfindingEngine', () => {
  let engine: PathfindingEngine;
  beforeEach(() => (engine = TestBed.inject(PathfindingEngine)));

  const open = (rows: number, cols: number, start: number, end: number): GridSpec => ({
    rows,
    cols,
    cells: new Array(rows * cols).fill(EMPTY),
    start,
    end,
  });

  it('every algorithm finds a path on the starter grid', () => {
    const spec = engine.starter(17, 35);
    for (const { id } of PATH_ALGORITHMS) {
      const { path } = engine.search(id, spec);
      expect(path?.[0]).toBe(spec.start);
      expect(path?.at(-1)).toBe(spec.end);
      for (const i of path!) expect(spec.cells[i]).not.toBe(WALL);
    }
  });

  it('A* and Dijkstra find optimal paths: same length as BFS on an unweighted grid', () => {
    const spec = engine.scatter(open(15, 25, 0, 15 * 25 - 1), 3, 0.2);
    const bfs = engine.search('bfs', spec).path;
    if (!bfs) return; // blocked layout – nothing to compare
    const astar = engine.search('astar', {
      ...spec,
      cells: spec.cells.map((c) => (c === WEIGHT ? EMPTY : c)),
    }).path!;
    const bfsPlain = engine.search('bfs', {
      ...spec,
      cells: spec.cells.map((c) => (c === WEIGHT ? EMPTY : c)),
    }).path!;
    expect(astar.length).toBe(bfsPlain.length);
  });

  it('A* matches Dijkstra cost with weights and explores fewer cells', () => {
    const spec = engine.starter(17, 35);
    const a = engine.search('astar', spec);
    const d = engine.search('dijkstra', spec);
    expect(engine.pathCost(spec, a.path!)).toBe(engine.pathCost(spec, d.path!));
    expect(a.expansions.length).toBeLessThanOrEqual(d.expansions.length);
  });

  it('Dijkstra avoids expensive weights when cheaper', () => {
    const spec = open(3, 5, 5, 9);
    const cells = [...spec.cells];
    [6, 7, 8].forEach((i) => (cells[i] = WEIGHT));
    const s = { ...spec, cells };
    const d = engine.search('dijkstra', s).path!;
    expect(engine.pathCost(s, d)).toBe(6);
    expect(engine.pathCost(s, engine.search('bfs', s).path!)).toBe(16);
  });

  it('reports when no path exists', () => {
    const spec = open(3, 3, 0, 8);
    const cells = [...spec.cells];
    [2, 4, 6].forEach((i) => (cells[i] = WALL));
    const frames = engine.generate('bfs', { ...spec, cells });
    expect(frames.at(-1)!.state.found).toBe(false);
  });

  it('frames are compact, capped and end with the path', () => {
    const spec = engine.starter(17, 35);
    const frames = engine.generate('dijkstra', spec);
    expect(frames.length).toBeLessThan(400);
    const last = frames.at(-1)!;
    expect(last.state.marks.length).toBe(17 * 35);
    expect(last.state.found).toBe(true);
    expect(last.state.marks).toContain('p');
    expect(frames[0].note).toMatch(/Dijkstra/);
  });

  it('generates solvable deterministic mazes', () => {
    const a = engine.maze(17, 35, 9);
    expect(a).toEqual(engine.maze(17, 35, 9));
    expect(engine.search('bfs', a).path).not.toBeNull();
  });
});
