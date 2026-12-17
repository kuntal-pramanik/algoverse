import { Injectable } from '@angular/core';
import { CallTracker } from '../../../shared/player/calls';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';
import {
  EnumerationMode,
  EnumerationState,
  HanoiState,
  PEG_NAMES,
  Peg,
  QueensState,
  SudokuState,
} from '../models/backtracking';

type Vars = Record<string, VarValue>;

export const PSEUDOCODE = {
  queens: [
    'solve(row):',
    '  if row = N: all queens placed ✓',
    '  for col ← 0 to N − 1',
    '    if no queen attacks (row, col)   ▸ column / diagonals',
    '      place queen at (row, col)',
    '      if solve(row + 1): return true',
    '      remove queen                  ▸ backtrack',
    '  return false                      ▸ dead end',
  ],
  hanoi: [
    'hanoi(n, from, to, via):',
    '  if n = 0: return',
    '  hanoi(n − 1, from, via, to)   ▸ clear the way',
    '  move disk n: from → to',
    '  hanoi(n − 1, via, to, from)   ▸ rebuild on top',
  ],
  sudoku: [
    'solve():',
    '  find next empty cell (r, c); none left → solved ✓',
    '  for d ← 1 to 9',
    '    if d not in row r, column c, 3×3 box',
    '      grid[r][c] ← d',
    '      if solve(): return true',
    '      grid[r][c] ← empty        ▸ backtrack',
    '  return false',
  ],
  subsets: [
    'explore(i, current):',
    '  if i = n: record current; return',
    '  current.push(a[i]); explore(i + 1)   ▸ include a[i]',
    '  current.pop(); explore(i + 1)        ▸ exclude a[i]',
  ],
  permutations: [
    'permute(current):',
    '  if |current| = n: record current; return',
    '  for x in a not used yet',
    '    current.push(x)       ▸ choose',
    '    permute(current)      ▸ explore',
    '    current.pop()         ▸ un-choose (backtrack)',
  ],
} as const;

/** Pushes a final frame even if the recorder hit its cap. */
function finish<S>(rec: FrameRecorder<S>, frame: Frame<S>): Frame<S>[] {
  const frames = rec.frames();
  frames.push(
    rec.truncated
      ? { ...frame, note: `${frame.note} (animation shortened – frame limit reached)` }
      : frame,
  );
  return frames;
}

interface TreeNode {
  id: string;
  label: string;
  edge: string;
  depth: number;
  children: TreeNode[];
  leaf: boolean;
}

/** Pure frame generators for the recursion & backtracking visualizers. */
@Injectable({ providedIn: 'root' })
export class BacktrackingEngine {
  // ── N-Queens ────────────────────────────────────────────────────
  queens(nIn: number): Frame<QueensState>[] {
    const n = Math.min(8, Math.max(4, Math.round(nIn)));
    const rec = new FrameRecorder<QueensState>();
    const queens = new Array<number>(n).fill(-1);
    const calls = new CallTracker();
    let tries = 0;
    let backtracks = 0;
    const snap = (
      note: string,
      line: number,
      marks: [number, number, VisualState, string?][] = [],
      vars: Vars = {},
      done = false,
    ) => {
      const over = new Map(marks.map(([r, c, s, v]) => [`${r},${c}`, { s, v }]));
      const board: MatrixCell[][] = Array.from({ length: n }, (_, r) =>
        Array.from({ length: n }, (_, c) => {
          const o = over.get(`${r},${c}`);
          const queen = queens[r] === c;
          return {
            value: o?.v ?? (queen ? '♛' : ''),
            state: o?.s ?? (queen ? (done ? 'found' : 'active') : 'default'),
          };
        }),
      );
      return {
        state: { board, queens: [...queens], tries, backtracks },
        note,
        line,
        vars: { N: n, tries, backtracks, ...vars },
        calls: calls.snapshot(),
      };
    };
    const attacker = (row: number, col: number): number => {
      for (let r = 0; r < row; r++) {
        const c = queens[r];
        if (c === col || Math.abs(c - col) === row - r) return r;
      }
      return -1;
    };
    rec.add(
      snap(
        `Place ${n} queens on a ${n}×${n} board so that no two share a row, column or diagonal. We go row by row: try each column, and if every column fails, step back and move the previous queen.`,
        0,
      ),
    );
    const solve = (row: number): boolean => {
      calls.enter(`solve(row ${row})`, `r${row}`);
      const ok = place(row);
      calls.exit(row === n ? 'true – all queens placed' : ok ? 'true' : 'false – dead end');
      return ok;
    };
    const place = (row: number): boolean => {
      if (row === n) return true;
      for (let col = 0; col < n; col++) {
        tries++;
        const by = attacker(row, col);
        if (by >= 0) {
          const how = queens[by] === col ? 'same column' : 'same diagonal';
          rec.add(
            snap(
              `Row ${row}, column ${col}: the queen at (${by}, ${queens[by]}) attacks this square (${how}) → not allowed, try the next column.`,
              3,
              [
                [row, col, 'removed', '✕'],
                [by, queens[by], 'swap'],
              ],
              { row, col },
            ),
          );
          continue;
        }
        queens[row] = col;
        rec.add(
          snap(
            `Row ${row}, column ${col} is safe – no queen above attacks it. Place a queen and move on to row ${row + 1}.`,
            4,
            [],
            { row, col },
          ),
        );
        if (solve(row + 1)) return true;
        queens[row] = -1;
        backtracks++;
        rec.add(
          snap(
            `Every column of row ${row + 1} failed, so the queen at (${row}, ${col}) must move. Remove it (backtrack) and try the next column in row ${row}.`,
            6,
            [[row, col, 'removed', '♛']],
            { row, col },
          ),
        );
      }
      return false;
    };
    const ok = solve(0);
    return finish(
      rec,
      snap(
        ok
          ? `Solved! All ${n} queens are placed after ${tries} tries and ${backtracks} backtracks. Columns per row: [${queens.join(', ')}].`
          : `No solution exists for N = ${n}.`,
        1,
        [],
        { solution: `[${queens.join(', ')}]` },
        true,
      ),
    );
  }

  // ── Tower of Hanoi ─────────────────────────────────────────────
  hanoi(nIn: number): Frame<HanoiState>[] {
    const n = Math.min(7, Math.max(1, Math.round(nIn)));
    const rec = new FrameRecorder<HanoiState>();
    const pegs: number[][] = [Array.from({ length: n }, (_, i) => n - i), [], []];
    const stack: string[] = [];
    const calls = new CallTracker();
    let moves = 0;
    const total = 2 ** n - 1;
    const snap = (
      note: string,
      line: number,
      vars: Vars = {},
      moving?: HanoiState['moving'],
    ): Frame<HanoiState> => ({
      state: { pegs: pegs.map((p) => [...p]), stack: [...stack], moves, moving },
      note,
      line,
      vars: { n, moves, 'minimum 2ⁿ − 1': total, ...vars },
      calls: calls.snapshot(),
    });
    rec.add(
      snap(
        `Move all ${n} disk${n > 1 ? 's' : ''} from peg A to peg C. Rules: move one disk at a time, and never put a bigger disk on a smaller one. Recursion idea: to move n disks, first move the n − 1 above it out of the way.`,
        0,
      ),
    );
    const solve = (k: number, from: Peg, to: Peg, via: Peg) => {
      if (k === 0) return;
      stack.push(`hanoi(${k}, ${PEG_NAMES[from]}, ${PEG_NAMES[to]}, ${PEG_NAMES[via]})`);
      calls.enter(stack[stack.length - 1], `${k}:${PEG_NAMES[from]}${PEG_NAMES[to]}`);
      rec.add(
        snap(
          k > 1
            ? `To move ${k} disks ${PEG_NAMES[from]} → ${PEG_NAMES[to]}, first park the top ${k - 1} on ${PEG_NAMES[via]} (a smaller copy of the same problem).`
            : `Only one disk to move ${PEG_NAMES[from]} → ${PEG_NAMES[to]} – nothing above it, so just move it.`,
          k > 1 ? 2 : 3,
          { k, from: PEG_NAMES[from], to: PEG_NAMES[to] },
        ),
      );
      solve(k - 1, from, via, to);
      const disk = pegs[from].pop()!;
      pegs[to].push(disk);
      moves++;
      rec.add(
        snap(
          `Move disk ${disk} from ${PEG_NAMES[from]} to ${PEG_NAMES[to]} (move ${moves} of ${total}).${k > 1 ? ` Now bring the ${k - 1} parked disk${k > 2 ? 's' : ''} from ${PEG_NAMES[via]} on top of it.` : ''}`,
          3,
          { k, disk, from: PEG_NAMES[from], to: PEG_NAMES[to] },
          { disk, from, to },
        ),
      );
      solve(k - 1, via, to, from);
      stack.pop();
      calls.exit(`${2 ** k - 1} move${k > 1 ? 's' : ''}`);
    };
    solve(n, 0, 2, 1);
    return finish(
      rec,
      snap(`Done in ${moves} moves – exactly 2^${n} − 1 = ${total}, the minimum possible.`, 0),
    );
  }

  // ── Sudoku ──────────────────────────────────────────────────────
  sudoku(puzzle: readonly (readonly number[])[], maxSteps = 200_000): Frame<SudokuState>[] {
    const g = puzzle.map((r) => [...r]);
    const given = g.map((r) => r.map((v) => v !== 0));
    const rec = new FrameRecorder<SudokuState>();
    let tries = 0;
    let backtracks = 0;
    let steps = 0;
    const snap = (
      note: string,
      line: number,
      hot?: [number, number, VisualState],
      vars: Vars = {},
      solved = false,
    ): Frame<SudokuState> => ({
      state: {
        grid: g.map((row, r) =>
          row.map((v, c) => {
            const isHot = hot && hot[0] === r && hot[1] === c;
            return {
              value: v || (isHot ? '·' : ''),
              state: isHot
                ? hot[2]
                : given[r][c]
                  ? 'visited'
                  : v
                    ? solved
                      ? 'sorted'
                      : 'found'
                    : 'default',
            } satisfies MatrixCell;
          }),
        ),
        tries,
        backtracks,
        solved,
      },
      note,
      line,
      vars: { tries, backtracks, ...vars },
    });
    const conflict = (r: number, c: number, d: number): string | null => {
      for (let k = 0; k < 9; k++) {
        if (g[r][k] === d) return 'row';
        if (g[k][c] === d) return 'column';
      }
      const br = r - (r % 3);
      const bc = c - (c % 3);
      for (let i = br; i < br + 3; i++)
        for (let j = bc; j < bc + 3; j++) if (g[i][j] === d) return 'box';
      return null;
    };
    const blanks = g.flat().filter((v) => v === 0).length;
    rec.add(
      snap(
        `Fill the ${blanks} empty cells so every row, column and 3×3 box contains 1–9 exactly once. Strategy: take the next empty cell, write the smallest digit that breaks no rule, and erase it later if we get stuck.`,
        0,
      ),
    );
    const solve = (): boolean => {
      if (++steps > maxSteps) return false;
      let r = -1;
      let c = -1;
      outer: for (let i = 0; i < 9; i++)
        for (let j = 0; j < 9; j++)
          if (g[i][j] === 0) {
            r = i;
            c = j;
            break outer;
          }
      if (r < 0) return true;
      const rejected: string[] = [];
      for (let d = 1; d <= 9; d++) {
        tries++;
        const why = conflict(r, c, d);
        if (why) {
          rejected.push(`${d} (${why})`);
          continue;
        }
        g[r][c] = d;
        rec.add(
          snap(
            `Cell (${r + 1}, ${c + 1}): ${rejected.length ? `${rejected.join(', ')} already used → ` : ''}${d} breaks no rule, write it and continue.`,
            4,
            [r, c, 'active'],
            { row: r + 1, col: c + 1, digit: d },
          ),
        );
        rejected.length = 0;
        if (solve()) return true;
        g[r][c] = 0;
        if (steps > maxSteps) return false;
      }
      backtracks++;
      rec.add(
        snap(
          `Cell (${r + 1}, ${c + 1}): no digit 1–9 fits any more – an earlier guess was wrong. Erase and go back (backtrack #${backtracks}).`,
          6,
          [r, c, 'removed'],
          { row: r + 1, col: c + 1 },
        ),
      );
      return false;
    };
    const ok = solve();
    return finish(
      rec,
      snap(
        ok
          ? `Solved! ${tries} digit checks and ${backtracks} backtracks.`
          : steps > maxSteps
            ? 'Gave up: this puzzle needs too many guesses for a plain backtracking demo.'
            : 'This puzzle has no solution – every path hit a dead end.',
        1,
        undefined,
        {},
        ok,
      ),
    );
  }

  // ── Subsets / permutations ──────────────────────────────────────
  enumerate(mode: EnumerationMode, itemsIn: readonly number[]): Frame<EnumerationState>[] {
    const items = [...new Set(itemsIn)].slice(0, mode === 'subsets' ? 5 : 4);
    const n = items.length;
    const show = (xs: readonly number[]) => (xs.length ? `{${xs.join(',')}}` : '∅');
    const showP = (xs: readonly number[]) => (xs.length ? xs.join('') : '·');

    // build the whole tree first so positions never shift
    let seq = 0;
    const build = (
      cur: number[],
      i: number,
      used: Set<number>,
      edge: string,
      depth: number,
    ): TreeNode => {
      const node: TreeNode = {
        id: `n${seq++}`,
        label: mode === 'subsets' ? show(cur) : showP(cur),
        edge,
        depth,
        children: [],
        leaf: false,
      };
      if (mode === 'subsets') {
        if (i === n) node.leaf = true;
        else {
          node.children.push(build([...cur, items[i]], i + 1, used, `+${items[i]}`, depth + 1));
          node.children.push(build(cur, i + 1, used, `−${items[i]}`, depth + 1));
        }
      } else if (cur.length === n) node.leaf = true;
      else {
        for (const x of items) {
          if (used.has(x)) continue;
          const u = new Set(used).add(x);
          node.children.push(build([...cur, x], 0, u, String(x), depth + 1));
        }
      }
      return node;
    };
    const root = build([], 0, new Set(), '', 0);
    const pos = layoutTree(
      root,
      (t) => t.children,
      (t) => t.id,
      { xGap: mode === 'subsets' ? 66 : 50, yGap: 78 },
    );

    const rec = new FrameRecorder<EnumerationState>();
    const visible: TreeNode[] = [];
    const parent = new Map<string, TreeNode>();
    const status = new Map<string, VisualState>();
    const results: string[] = [];
    let current: number[] = [];

    const snap = (
      note: string,
      line: number,
      active: TreeNode | null,
      vars: Vars = {},
    ): Frame<EnumerationState> => {
      const onPath = new Set<string>();
      for (let t = active; t; t = parent.get(t.id) ?? null) onPath.add(t.id);
      const nodes: GraphNodeDatum[] = visible.map((t) => {
        const p = pos.get(t.id)!;
        return {
          id: t.id,
          x: p.x,
          y: p.y,
          label: t.label,
          shape: mode === 'subsets' ? 'rect' : 'circle',
          state:
            t === active
              ? 'active'
              : onPath.has(t.id)
                ? 'frontier'
                : (status.get(t.id) ?? 'default'),
        };
      });
      const edges: GraphEdgeDatum[] = visible
        .filter((t) => parent.has(t.id))
        .map((t) => ({
          id: `e-${t.id}`,
          from: parent.get(t.id)!.id,
          to: t.id,
          label: t.edge,
          state: onPath.has(t.id) ? 'active' : status.get(t.id) === 'found' ? 'sorted' : 'default',
        }));
      return {
        state: {
          nodes,
          edges,
          current: current.map((v) => ({ id: `v${v}`, value: v, state: 'active' as VisualState })),
          results: [...results],
        },
        note,
        line,
        vars: {
          n,
          depth: active?.depth ?? 0,
          found: results.length,
          current: `[${current.join(', ')}]`,
          ...vars,
        },
      };
    };

    const totalLeaves = mode === 'subsets' ? 2 ** n : factorial(n);
    visible.push(root);
    rec.add(
      snap(
        mode === 'subsets'
          ? `List every subset of {${items.join(', ')}}. For each element we make one yes/no decision – include it or not – so the tree has 2^${n} = ${totalLeaves} leaves, one per subset.`
          : `List every ordering of {${items.join(', ')}}. At each level we choose one unused element, so there are ${n}! = ${totalLeaves} leaves, one per permutation.`,
        0,
        root,
      ),
    );

    const walk = (t: TreeNode, i: number) => {
      if (t.leaf) {
        status.set(t.id, 'found');
        results.push(mode === 'subsets' ? show(current) : `[${current.join(', ')}]`);
        rec.add(
          snap(
            `Reached a leaf: every decision is made, so record ${results.at(-1)} (result ${results.length} of ${totalLeaves}).`,
            1,
            t,
          ),
        );
        return;
      }
      t.children.forEach((child, k) => {
        parent.set(child.id, t);
        visible.push(child);
        if (mode === 'subsets') {
          const include = k === 0;
          if (include) current = [...current, items[i]];
          rec.add(
            snap(
              include
                ? `Decision ${i + 1}: INCLUDE ${items[i]} → current = ${show(current)}. Go deeper.`
                : `Back at decision ${i + 1}: now EXCLUDE ${items[i]} → current = ${show(current)}. Explore the other branch.`,
              include ? 2 : 3,
              child,
              { i, element: items[i] },
            ),
          );
          walk(child, i + 1);
          if (include) current = current.slice(0, -1);
        } else {
          const x = Number(child.edge);
          current = [...current, x];
          rec.add(
            snap(
              `Choose ${x} (not used yet) → current = [${current.join(', ')}]. Explore from here.`,
              3,
              child,
              { choose: x },
            ),
          );
          walk(child, 0);
          current = current.slice(0, -1);
          rec.add(
            snap(
              `Un-choose ${x} (backtrack) → current = [${current.join(', ')}] so the next option can be tried.`,
              5,
              t,
              { undo: x },
            ),
          );
        }
        status.set(child.id, status.get(child.id) === 'found' ? 'found' : 'visited');
      });
    };
    walk(root, 0);
    return finish(
      rec,
      snap(
        `All ${results.length} ${mode === 'subsets' ? 'subsets' : 'permutations'} found by exploring the whole decision tree.`,
        0,
        null,
      ),
    );
  }
}

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

/** Parses a sudoku in 81 chars (digits, 0 or . for blanks; whitespace ignored). */
export function parseSudoku(text: string): { grid?: number[][]; error?: string } {
  const chars = text.replace(/\s|\|/g, '').replace(/[.\-_]/g, '0');
  if (!/^\d*$/.test(chars)) return { error: 'Use only digits 1–9 and 0 or . for empty cells.' };
  if (chars.length !== 81)
    return { error: `A sudoku needs exactly 81 cells – you entered ${chars.length}.` };
  const grid = Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => Number(chars[r * 9 + c])),
  );
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++) {
      const d = grid[r][c];
      if (!d) continue;
      for (let k = 0; k < 9; k++) {
        if (k !== c && grid[r][k] === d)
          return { error: `Digit ${d} appears twice in row ${r + 1}.` };
        if (k !== r && grid[k][c] === d)
          return { error: `Digit ${d} appears twice in column ${c + 1}.` };
      }
      const br = r - (r % 3);
      const bc = c - (c % 3);
      for (let i = br; i < br + 3; i++)
        for (let j = bc; j < bc + 3; j++)
          if ((i !== r || j !== c) && grid[i][j] === d)
            return { error: `Digit ${d} appears twice in a 3×3 box.` };
    }
  if (chars.split('').filter((ch) => ch !== '0').length < 17)
    return { error: 'Give at least 17 clues – fewer cannot define a unique puzzle.' };
  return { grid };
}
