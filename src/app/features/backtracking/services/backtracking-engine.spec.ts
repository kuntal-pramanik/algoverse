import { TestBed } from '@angular/core/testing';
import { SUDOKU_PUZZLES } from '../../../data/mocks/backtracking';
import { BacktrackingEngine, PSEUDOCODE, parseSudoku } from './backtracking-engine';

describe('BacktrackingEngine', () => {
  let engine: BacktrackingEngine;
  beforeEach(() => (engine = TestBed.inject(BacktrackingEngine)));

  for (const n of [4, 5, 6, 8]) {
    it(`n-queens N=${n} produces a valid placement`, () => {
      const frames = engine.queens(n);
      const q = frames.at(-1)!.state.queens;
      expect(q.every((c) => c >= 0)).toBe(true);
      for (let a = 0; a < n; a++)
        for (let b = a + 1; b < n; b++) {
          expect(q[a]).not.toBe(q[b]);
          expect(Math.abs(q[a] - q[b])).not.toBe(b - a);
        }
      for (const f of frames) expect(f.line ?? 0).toBeLessThan(PSEUDOCODE.queens.length);
    });
  }

  it('hanoi uses 2ⁿ − 1 legal moves', () => {
    for (const n of [1, 3, 5]) {
      const frames = engine.hanoi(n);
      const last = frames.at(-1)!.state;
      expect(last.moves).toBe(2 ** n - 1);
      expect(last.pegs[2]).toEqual(Array.from({ length: n }, (_, i) => n - i));
      for (const f of frames)
        for (const peg of f.state.pegs)
          for (let k = 1; k < peg.length; k++) expect(peg[k]).toBeLessThan(peg[k - 1]);
    }
  });

  for (const id of ['easy', 'medium'] as const) {
    it(`sudoku ${id} is solved validly`, () => {
      const { grid } = parseSudoku(SUDOKU_PUZZLES[id].join(''));
      const frames = engine.sudoku(grid!);
      const last = frames.at(-1)!.state;
      expect(last.solved).toBe(true);
      const g = last.grid.map((r) => r.map((c) => Number(c.value)));
      const ok = (xs: number[]) => [...xs].sort().join('') === '123456789';
      for (let i = 0; i < 9; i++) {
        expect(ok(g[i])).toBe(true);
        expect(ok(g.map((r) => r[i]))).toBe(true);
      }
      expect(frames.length).toBeLessThan(4500);
    });
  }

  it('parseSudoku reports friendly errors', () => {
    expect(parseSudoku('123').error).toContain('81');
    expect(parseSudoku('11' + '0'.repeat(79)).error).toContain('row 1');
    expect(parseSudoku('x'.repeat(81)).error).toContain('digits');
  });

  it('enumerates 2ⁿ subsets and n! permutations', () => {
    const subsets = engine.enumerate('subsets', [1, 2, 3]).at(-1)!.state;
    expect(subsets.results.length).toBe(8);
    expect(new Set(subsets.results).size).toBe(8);
    expect(subsets.nodes.length).toBe(15);
    const perms = engine.enumerate('permutations', [1, 2, 3, 4]).at(-1)!.state;
    expect(perms.results.length).toBe(24);
    expect(new Set(perms.results).size).toBe(24);
  });

  it('hanoi and n-queens record their recursion', () => {
    const hanoi = engine.hanoi(4).at(-1)!.calls!;
    expect(hanoi.size).toBe(2 ** 4 - 1);
    expect(hanoi.stack).toEqual([]);
    expect(hanoi.nodes[0].result).toBe('15 moves');
    const queens = engine.queens(5);
    const deepest = Math.max(...queens.map((f) => f.calls!.stack.length));
    expect(deepest).toBe(5); // solve(row 0) … solve(row 4); solve(row 5) returns at once
    expect(queens.at(-1)!.calls!.nodes[0].result).toBe('true');
  });
});
