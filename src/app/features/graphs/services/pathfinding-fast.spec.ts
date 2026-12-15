import { TestBed } from '@angular/core/testing';
import { EMPTY, GridSpec, WALL } from '../models/pathfinding';
import { seededRandom } from '../../../shared/random/seeded-random';
import { PathfindingEngine } from './pathfinding-engine';

function randomGrid(seed: number, density: number): GridSpec {
  const rand = seededRandom(seed);
  const [rows, cols] = [9, 13];
  const cells = Array.from({ length: rows * cols }, () => (rand() < density ? WALL : EMPTY));
  const start = Math.floor(rand() * cells.length);
  let end = Math.floor(rand() * cells.length);
  if (end === start) end = (end + 1) % cells.length;
  cells[start] = cells[end] = EMPTY;
  return { rows, cols, cells, start, end };
}

describe('bidirectional and jump point search', () => {
  const engine = () => TestBed.inject(PathfindingEngine);

  it('always find a valid path of the same length as BFS', () => {
    const e = engine();
    let solved = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const spec = randomGrid(seed, [0, 0.15, 0.3, 0.45][seed % 4]);
      const want = e.search('bfs', spec).path;
      for (const algo of ['bidirectional', 'jps'] as const) {
        const got = e.search(algo, spec).path;
        expect(got?.length, `${algo} seed ${seed}`).toBe(want?.length);
        if (!got) continue;
        solved++;
        expect([got[0], got.at(-1)]).toEqual([spec.start, spec.end]);
        for (let i = 1; i < got.length; i++)
          expect(e.neighbours(spec, got[i - 1])).toContain(got[i]);
      }
    }
    expect(solved).toBeGreaterThan(300);
  });

  it('expand far fewer cells than BFS on an open grid', () => {
    const e = engine();
    const spec = { ...e.starter(17, 35), cells: new Array<number>(17 * 35).fill(EMPTY) };
    const count = (a: 'bfs' | 'bidirectional' | 'jps') => e.search(a, spec).expansions.length;
    expect(count('bidirectional')).toBeLessThan(count('bfs'));
    expect(count('jps')).toBeLessThan(count('bfs') / 5);
  });

  it('tell the story from the goal to the result', () => {
    const e = engine();
    const spec = e.starter(17, 35);
    const blocked = { ...spec, cells: spec.cells.map((c, i) => (i % 35 === 11 ? WALL : c)) };
    for (const algo of ['bidirectional', 'jps'] as const) {
      const frames = e.generate(algo, spec);
      expect(frames.at(-1)!.state.found).toBe(true);
      expect(frames.at(-1)!.state.pathLength).toBe(e.search('bfs', spec).path!.length - 1);
      for (const f of frames) expect(f.line ?? -1).toBeLessThan(e.info(algo).pseudocode.length);
      expect(e.generate(algo, blocked).at(-1)!.state.found).toBe(false);
    }
  });
});
