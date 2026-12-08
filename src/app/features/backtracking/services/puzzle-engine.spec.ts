import { TestBed } from '@angular/core/testing';
import { COLORING_GRAPHS, MAZE_PRESETS, WORD_SEARCH_BOARD } from '../../../data/mocks/backtracking';
import { Frame } from '../../../shared/player/frame';
import { PuzzleEngine, parseColoringGraph } from './puzzle-engine';

const KNIGHT = [
  [2, 1],
  [1, 2],
  [-1, 2],
  [-2, 1],
  [-2, -1],
  [-1, -2],
  [1, -2],
  [2, -1],
];

function frameInvariants(frames: Frame<unknown>[], lines: number): void {
  expect(frames.length).toBeGreaterThan(2);
  for (const f of frames) {
    expect(f.note.length).toBeGreaterThan(0);
    expect(f.line ?? -1).toBeLessThan(lines);
  }
}

/** Brute-force reachability through open cells (4-neighbour). */
function reachable(maze: readonly (readonly number[])[]): boolean {
  const R = maze.length;
  const C = maze[0].length;
  if (!maze[0][0] || !maze[R - 1][C - 1]) return false;
  const seen = new Set(['0,0']);
  const q: [number, number][] = [[0, 0]];
  while (q.length) {
    const [r, c] = q.shift()!;
    if (r === R - 1 && c === C - 1) return true;
    for (const [dr, dc] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= R || nc >= C || !maze[nr][nc] || seen.has(`${nr},${nc}`))
        continue;
      seen.add(`${nr},${nc}`);
      q.push([nr, nc]);
    }
  }
  return false;
}

/** All multisets (non-decreasing) of candidates summing to target – reference. */
function combos(
  cand: number[],
  target: number,
  start = 0,
  cur: number[] = [],
  out: string[] = [],
): string[] {
  if (target === 0) out.push(cur.join(' + '));
  for (let i = start; i < cand.length; i++)
    if (cand[i] <= target) combos(cand, target - cand[i], i, [...cur, cand[i]], out);
  return out;
}

describe('PuzzleEngine', () => {
  let engine: PuzzleEngine;
  beforeEach(() => (engine = TestBed.inject(PuzzleEngine)));

  describe('rat in a maze', () => {
    for (const [name, maze] of Object.entries(MAZE_PRESETS)) {
      it(`${name}: solved iff reachable, and the path is valid`, () => {
        const frames = engine.ratMaze(maze);
        frameInvariants(frames, 8);
        const last = frames.at(-1)!.state;
        expect(last.solved).toBe(reachable(maze));
        if (last.solved) {
          // path cells are open, contiguous by number, start at S and end at E
          const steps = new Map<number, [number, number]>();
          last.grid.forEach((row, r) =>
            row.forEach((cell, c) => {
              if (cell.state === 'path') {
                expect(maze[r][c]).toBe(1);
                const n =
                  typeof cell.value === 'number' ? cell.value : cell.value === 'S' ? 1 : last.depth;
                steps.set(n, [r, c]);
              }
            }),
          );
          expect(steps.size).toBe(last.depth);
          for (let k = 2; k <= last.depth; k++) {
            const [a, b] = steps.get(k - 1)!;
            const [x, y] = steps.get(k)!;
            expect(Math.abs(a - x) + Math.abs(b - y)).toBe(1);
          }
        }
      });
    }
  });

  describe('graph colouring', () => {
    it('produces a valid colouring when one exists', () => {
      const frames = engine.graphColoring(COLORING_GRAPHS.map, 3);
      frameInvariants(frames, 8);
      const last = frames.at(-1)!.state;
      expect(last.solved).toBe(true);
      const colour = new Map(last.nodes.map((n) => [n.id, n.badge]));
      expect([...colour.values()].every(Boolean)).toBe(true);
      for (const [a, b] of COLORING_GRAPHS.map.edges) expect(colour.get(a)).not.toBe(colour.get(b));
    });

    it('wheel W5 needs 4 colours; bipartite needs only 2', () => {
      expect(engine.graphColoring(COLORING_GRAPHS.wheel, 3).at(-1)!.state.solved).toBe(false);
      expect(engine.graphColoring(COLORING_GRAPHS.wheel, 4).at(-1)!.state.solved).toBe(true);
      expect(engine.graphColoring(COLORING_GRAPHS.bipartite, 2).at(-1)!.state.solved).toBe(true);
      expect(engine.graphColoring(COLORING_GRAPHS.bipartite, 1).at(-1)!.state.solved).toBe(false);
    });

    it('parses custom edge lists', () => {
      expect(parseColoringGraph('A-B, b-c').graph?.nodes.map((n) => n.id)).toEqual(['A', 'B', 'C']);
      expect(parseColoringGraph('A-A').error).toContain('itself');
      expect(parseColoringGraph('A B').error).toContain('not an edge');
    });
  });

  describe("knight's tour", () => {
    for (const n of [5, 6, 8]) {
      it(`Warnsdorff completes a valid ${n}×${n} tour`, () => {
        const frames = engine.knightsTour(n, 'warnsdorff');
        frameInvariants(frames, 8);
        const last = frames.at(-1)!.state;
        expect(last.solved).toBe(true);
        const at = new Map<number, [number, number]>();
        last.grid.forEach((row, r) =>
          row.forEach((cell, c) => at.set(cell.value as number, [r, c])),
        );
        expect(at.size).toBe(n * n);
        expect(at.get(1)).toEqual([0, 0]);
        for (let k = 2; k <= n * n; k++) {
          const [a, b] = at.get(k - 1)!;
          const [x, y] = at.get(k)!;
          expect(KNIGHT.some(([dr, dc]) => a + dr === x && b + dc === y)).toBe(true);
        }
      });
    }

    it('plain backtracking also finds a 5×5 tour (with more work)', () => {
      const plain = engine.knightsTour(5, 'plain').at(-1)!.state;
      const smart = engine.knightsTour(5, 'warnsdorff').at(-1)!.state;
      expect(plain.solved).toBe(true);
      expect(plain.tries).toBeGreaterThanOrEqual(smart.tries);
    });
  });

  describe('combination sum', () => {
    it('finds exactly the reference combinations', () => {
      for (const [cand, target] of [
        [[2, 3, 5], 8],
        [[2, 3, 6, 7], 7],
        [[4, 6], 5],
      ] as [number[], number][]) {
        const frames = engine.combinationSum(cand, target);
        frameInvariants(frames, 6);
        expect([...frames.at(-1)!.state.results].sort()).toEqual(combos(cand, target).sort());
      }
    });
  });

  describe('word search', () => {
    it('finds present words with an adjacent, letter-correct path', () => {
      for (const word of ['ABCCED', 'SEE']) {
        const frames = engine.wordSearch(WORD_SEARCH_BOARD, word);
        frameInvariants(frames, 8);
        const last = frames.at(-1)!.state;
        expect(last.solved).toBe(true);
        const at = new Map<number, [number, number, string]>();
        last.grid.forEach((row, r) =>
          row.forEach(
            (cell, c) => cell.sub && at.set(Number(cell.sub), [r, c, String(cell.value)]),
          ),
        );
        expect([...Array(word.length)].map((_, i) => at.get(i + 1)![2]).join('')).toBe(word);
        for (let k = 2; k <= word.length; k++) {
          const [a, b] = at.get(k - 1)!;
          const [x, y] = at.get(k)!;
          expect(Math.abs(a - x) + Math.abs(b - y)).toBe(1);
        }
      }
    });

    it('reports words that are not present', () => {
      expect(engine.wordSearch(WORD_SEARCH_BOARD, 'ABCB').at(-1)!.state.solved).toBe(false);
      expect(engine.wordSearch(WORD_SEARCH_BOARD, 'XYZ').at(-1)!.note).toContain('not in the grid');
    });
  });
});
