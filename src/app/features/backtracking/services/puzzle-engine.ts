import { Injectable } from '@angular/core';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';
import {
  ColoringState,
  EnumerationState,
  GridSearchState,
  KnightStrategy,
  PuzzleGraph,
} from '../models/backtracking';

type Vars = Record<string, VarValue>;

export const PUZZLE_CODE = {
  ratMaze: [
    'solve(r, c):',
    '  if (r, c) is outside, a wall or on the path: return false',
    '  add (r, c) to the path',
    '  if (r, c) is the exit: return true',
    '  for move in [down, right, up, left]',
    '    if solve(next cell): return true',
    '  remove (r, c) from the path   ▸ dead end – backtrack',
    '  return false',
  ],
  coloring: [
    'colour(v):',
    '  if every vertex is coloured: return true',
    '  for c ← 1 to m',
    '    if no neighbour of v already has colour c',
    '      colour[v] ← c',
    '      if colour(next vertex): return true',
    '      colour[v] ← none          ▸ backtrack',
    '  return false',
  ],
  knight: [
    'tour(r, c, move):',
    '  board[r][c] ← move',
    '  if move = n²: return true',
    '  candidates ← unvisited knight jumps from (r, c)',
    '  (Warnsdorff) sort candidates by fewest onward moves',
    '  for (nr, nc) in candidates',
    '    if tour(nr, nc, move + 1): return true',
    '  board[r][c] ← empty           ▸ backtrack',
  ],
  combination: [
    'find(remaining, start, chosen):',
    '  if remaining = 0: record chosen; return',
    '  for i ← start to k − 1          ▸ candidates sorted',
    '    if cand[i] > remaining: break   ▸ prune – larger ones fail too',
    '    find(remaining − cand[i], i, chosen + cand[i])',
    '    (returning here = backtrack)',
  ],
  wordSearch: [
    'for each cell (r, c): if dfs(r, c, 0): return true',
    'dfs(r, c, k):',
    '  if outside, used, or grid[r][c] ≠ word[k]: return false',
    '  if k = last index: return true',
    '  mark (r, c) used',
    '  for each neighbour: if dfs(neighbour, k + 1): return true',
    '  unmark (r, c)                 ▸ backtrack',
    '  return false',
  ],
} as const;

/** Colour index → visual state (at most 4 colours). */
export const COLOR_STATES: readonly VisualState[] = ['active', 'compare', 'sorted', 'pivot'];

const DIRS: readonly { dr: number; dc: number; name: string }[] = [
  { dr: 1, dc: 0, name: 'down' },
  { dr: 0, dc: 1, name: 'right' },
  { dr: -1, dc: 0, name: 'up' },
  { dr: 0, dc: -1, name: 'left' },
];
const KNIGHT = [
  [2, 1],
  [1, 2],
  [-1, 2],
  [-2, 1],
  [-2, -1],
  [-1, -2],
  [1, -2],
  [2, -1],
] as const;

function finish<S>(rec: FrameRecorder<S>, frame: Frame<S>): Frame<S>[] {
  const frames = rec.frames();
  frames.push(
    rec.truncated
      ? { ...frame, note: `${frame.note} (animation shortened – frame limit reached)` }
      : frame,
  );
  return frames;
}

const cellName = (r: number, c: number) => `(${r},${c})`;

/** Frame generators for rat in a maze, graph colouring, knight's tour, combination sum and word search. */
@Injectable({ providedIn: 'root' })
export class PuzzleEngine {
  // ── Rat in a maze ───────────────────────────────────────────────
  ratMaze(maze: readonly (readonly number[])[]): Frame<GridSearchState>[] {
    const R = maze.length;
    const C = maze[0]?.length ?? 0;
    const open = (r: number, c: number) => r >= 0 && c >= 0 && r < R && c < C && maze[r][c] === 1;
    const rec = new FrameRecorder<GridSearchState>();
    const onPath = new Map<string, number>();
    const dead = new Set<string>();
    let tries = 0;
    let backtracks = 0;
    let solved = false;
    const key = (r: number, c: number) => `${r},${c}`;

    const snap = (
      note: string,
      line: number,
      head?: [number, number],
      probe?: [number, number, VisualState],
      vars: Vars = {},
    ): Frame<GridSearchState> => {
      const grid: MatrixCell[][] = maze.map((row, r) =>
        row.map((v, c) => {
          const k = key(r, c);
          const label = r === 0 && c === 0 ? 'S' : r === R - 1 && c === C - 1 ? 'E' : '';
          let state: VisualState = v === 1 ? 'default' : 'wall';
          let value: string | number = label;
          if (dead.has(k)) state = 'removed';
          if (onPath.has(k)) {
            state = solved ? 'path' : 'frontier';
            value = label || onPath.get(k)!;
          }
          if (head && head[0] === r && head[1] === c) state = solved ? 'path' : 'active';
          if (probe && probe[0] === r && probe[1] === c) state = probe[2];
          return { value, state };
        }),
      );
      return {
        state: { grid, tries, backtracks, solved, depth: onPath.size },
        note,
        line,
        vars: { tries, backtracks, pathLength: onPath.size, ...vars },
      };
    };

    rec.add(
      snap(
        `Goal: lead the rat from S (top-left) to E (bottom-right) through open cells. At every cell try the moves in the order down, right, up, left; if every move fails, the cell is a dead end, so step back (backtrack) and try the next option one level up.`,
        -1,
      ),
    );
    if (!open(0, 0) || !open(R - 1, C - 1)) {
      return finish(rec, snap('The start or the exit is a wall, so there is no way through.', 1));
    }

    const solve = (r: number, c: number): boolean => {
      tries++;
      onPath.set(key(r, c), onPath.size + 1);
      rec.add(
        snap(
          `Step ${onPath.size}: enter ${cellName(r, c)} and add it to the path.`,
          2,
          [r, c],
          undefined,
          { r, c },
        ),
      );
      if (r === R - 1 && c === C - 1) {
        solved = true;
        return true;
      }
      for (const d of DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        const k = key(nr, nc);
        if (nr < 0 || nc < 0 || nr >= R || nc >= C) continue; // outside – silently skip
        if (!open(nr, nc)) {
          rec.add(
            snap(
              `Try ${d.name} → ${cellName(nr, nc)} is a wall – blocked.`,
              1,
              [r, c],
              [nr, nc, 'removed'],
              { move: d.name },
            ),
          );
          continue;
        }
        if (onPath.has(k)) continue;
        if (dead.has(k)) {
          rec.add(
            snap(
              `Try ${d.name} → ${cellName(nr, nc)} is a known dead end – skip it.`,
              1,
              [r, c],
              [nr, nc, 'removed'],
              { move: d.name },
            ),
          );
          continue;
        }
        rec.add(
          snap(
            `Try ${d.name} → ${cellName(nr, nc)} is open, so go there.`,
            5,
            [r, c],
            [nr, nc, 'compare'],
            { move: d.name },
          ),
        );
        if (solve(nr, nc)) return true;
        rec.add(
          snap(`Back at ${cellName(r, c)} – ${d.name} led nowhere, try the next direction.`, 4, [
            r,
            c,
          ]),
        );
      }
      onPath.delete(key(r, c));
      dead.add(key(r, c));
      backtracks++;
      rec.add(
        snap(
          `${cellName(r, c)} is a dead end: every direction failed. Remove it from the path and backtrack.`,
          6,
          undefined,
          [r, c, 'removed'],
          { r, c },
        ),
      );
      return false;
    };

    const ok = solve(0, 0);
    return finish(
      rec,
      ok
        ? snap(
            `Escaped! A path of ${onPath.size} cells from S to E, found with ${tries} cell visits and ${backtracks} backtracks.`,
            3,
          )
        : snap(
            `Every route was explored and each one ended in a dead end – this maze has no way out (${backtracks} backtracks).`,
            7,
          ),
    );
  }

  // ── Graph colouring ─────────────────────────────────────────────
  graphColoring(graph: PuzzleGraph, m: number): Frame<ColoringState>[] {
    const ids = graph.nodes.map((n) => n.id);
    const adj = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [a, b] of graph.edges) {
      adj.get(a)?.push(b);
      adj.get(b)?.push(a);
    }
    const colour = new Map<string, number>();
    const rec = new FrameRecorder<ColoringState>();
    let tries = 0;
    let backtracks = 0;
    let solved = false;

    const snap = (
      note: string,
      line: number,
      focus?: string,
      conflict?: string,
      vars: Vars = {},
    ): Frame<ColoringState> => {
      const nodes: GraphNodeDatum[] = graph.nodes.map((n) => {
        const c = colour.get(n.id);
        let state: VisualState = c === undefined ? 'default' : COLOR_STATES[c];
        if (n.id === conflict) state = 'removed';
        return {
          id: n.id,
          x: n.x,
          y: n.y,
          label: n.id,
          state,
          badge: c === undefined ? undefined : `c${c + 1}`,
          sub: n.id === focus ? '◆' : undefined,
        };
      });
      const edges: GraphEdgeDatum[] = graph.edges.map(([a, b]) => ({
        id: `${a}-${b}`,
        from: a,
        to: b,
        state:
          conflict && ((a === focus && b === conflict) || (b === focus && a === conflict))
            ? 'removed'
            : focus && (a === focus || b === focus)
              ? 'compare'
              : 'default',
      }));
      return {
        state: { nodes, edges, tries, backtracks, solved },
        note,
        line,
        vars: { m, coloured: colour.size, tries, backtracks, ...vars },
      };
    };

    rec.add(
      snap(
        `Goal: give every vertex one of ${m} colour${m > 1 ? 's' : ''} so that no edge joins two vertices of the same colour. Colour vertices in order ${ids.join(', ')}; for each, try colour 1, 2, … and backtrack when none fits.`,
        -1,
      ),
    );

    const go = (i: number): boolean => {
      if (i === ids.length) {
        solved = true;
        return true;
      }
      const v = ids[i];
      for (let c = 0; c < m; c++) {
        tries++;
        const clash = (adj.get(v) ?? []).find((u) => colour.get(u) === c);
        if (clash) {
          colour.set(v, c);
          rec.add(
            snap(
              `Try colour ${c + 1} on ${v}: neighbour ${clash} already has colour ${c + 1} – conflict, so this colour is not allowed.`,
              3,
              v,
              clash,
              { vertex: v, colour: c + 1 },
            ),
          );
          colour.delete(v);
          continue;
        }
        colour.set(v, c);
        rec.add(
          snap(
            `Colour ${v} with colour ${c + 1}: none of its neighbours (${(adj.get(v) ?? []).join(', ') || 'none'}) uses it.`,
            4,
            v,
            undefined,
            { vertex: v, colour: c + 1 },
          ),
        );
        if (go(i + 1)) return true;
        colour.delete(v);
        backtracks++;
        rec.add(
          snap(
            `Later vertices got stuck, so undo ${v}'s colour ${c + 1} and try the next one.`,
            6,
            v,
            undefined,
            { vertex: v },
          ),
        );
      }
      rec.add(
        snap(
          `No colour 1–${m} works for ${v} with the current choices → backtrack to the previous vertex.`,
          7,
          v,
          undefined,
          { vertex: v },
        ),
      );
      return false;
    };

    const ok = go(0);
    return finish(
      rec,
      ok
        ? snap(
            `Done: a valid ${m}-colouring – every edge joins different colours (${tries} tries, ${backtracks} backtracks).`,
            1,
          )
        : snap(
            `Impossible with ${m} colour${m > 1 ? 's' : ''}: every assignment ran into a conflict. Try more colours.`,
            7,
          ),
    );
  }

  // ── Knight's tour ───────────────────────────────────────────────
  knightsTour(
    nIn: number,
    strategy: KnightStrategy,
    maxSteps = 2_000_000,
  ): Frame<GridSearchState>[] {
    const n = Math.min(8, Math.max(5, Math.round(nIn)));
    const board = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const rec = new FrameRecorder<GridSearchState>();
    let tries = 0;
    let backtracks = 0;
    let solved = false;
    let gaveUp = false;
    let depth = 0;
    const inside = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n;
    const moves = (r: number, c: number) =>
      KNIGHT.map(([dr, dc]) => [r + dr, c + dc] as [number, number]).filter(
        ([a, b]) => inside(a, b) && board[a][b] === 0,
      );

    const snap = (
      note: string,
      line: number,
      head?: [number, number],
      cands: [number, number, number][] = [],
      vars: Vars = {},
    ): Frame<GridSearchState> => {
      const candMap = new Map(cands.map(([r, c, d]) => [`${r},${c}`, d]));
      const grid: MatrixCell[][] = board.map((row, r) =>
        row.map((v, c) => {
          const k = `${r},${c}`;
          if (candMap.has(k))
            return {
              value: '',
              state: 'compare' as VisualState,
              sub: strategy === 'warnsdorff' ? String(candMap.get(k)) : undefined,
            };
          if (v === 0) return { value: '', state: 'default' as VisualState };
          const isHead = head && head[0] === r && head[1] === c;
          return {
            value: v,
            state: (solved ? 'found' : isHead ? 'active' : 'visited') as VisualState,
          };
        }),
      );
      return {
        state: { grid, tries, backtracks, solved, depth },
        note,
        line,
        vars: { n, move: depth, tries, backtracks, ...vars },
      };
    };

    rec.add(
      snap(
        strategy === 'warnsdorff'
          ? `Goal: jump the knight to all ${n * n} squares exactly once, starting at the top-left. Warnsdorff's rule: always jump to the square with the FEWEST onward moves (small numbers on the highlighted squares) – it visits awkward squares early so we almost never get stuck.`
          : `Goal: jump the knight to all ${n * n} squares exactly once, starting at the top-left. Plain backtracking tries jumps in a fixed order and undoes them when it gets stuck – watch how much work that takes.`,
        -1,
      ),
    );

    const tour = (r: number, c: number): boolean => {
      if (tries >= maxSteps) {
        gaveUp = true;
        return false;
      }
      tries++;
      depth++;
      board[r][c] = depth;
      if (depth === n * n) {
        solved = true;
        return true;
      }
      let cands = moves(r, c).map(
        ([a, b]) => [a, b, moves(a, b).length] as [number, number, number],
      );
      if (strategy === 'warnsdorff') cands = [...cands].sort((x, y) => x[2] - y[2]);
      rec.add(
        snap(
          cands.length
            ? strategy === 'warnsdorff'
              ? `Move ${depth}: knight on ${cellName(r, c)}. Unvisited jumps and their onward moves: ${cands.map(([a, b, d]) => `${cellName(a, b)}→${d}`).join(', ')}. Pick the smallest first.`
              : `Move ${depth}: knight on ${cellName(r, c)}. ${cands.length} unvisited jump${cands.length > 1 ? 's' : ''} – try them in order.`
            : `Move ${depth}: knight on ${cellName(r, c)} but no unvisited square is reachable – stuck.`,
          cands.length ? 4 : 3,
          [r, c],
          cands,
          { r, c, options: cands.length },
        ),
      );
      for (const [a, b] of cands) {
        if (tour(a, b)) return true;
        if (gaveUp) return false;
      }
      board[r][c] = 0;
      depth--;
      backtracks++;
      rec.add(
        snap(
          `Every jump from ${cellName(r, c)} failed – erase move ${depth + 1} and backtrack.`,
          7,
          undefined,
          [],
          { r, c },
        ),
      );
      return false;
    };

    tour(0, 0);
    return finish(
      rec,
      solved
        ? snap(
            `Tour complete! All ${n * n} squares visited with ${tries} jumps tried and ${backtracks} backtracks.`,
            2,
          )
        : gaveUp
          ? snap(
              `Gave up after ${maxSteps.toLocaleString()} attempts without a full tour – plain backtracking explodes; switch to Warnsdorff's rule.`,
              7,
            )
          : snap(`No knight's tour exists from the corner of a ${n}×${n} board.`, 7),
    );
  }

  // ── Combination sum ─────────────────────────────────────────────
  combinationSum(
    candidatesIn: readonly number[],
    target: number,
    maxNodes = 160,
  ): Frame<EnumerationState>[] {
    const cand = [...new Set(candidatesIn)].filter((x) => x > 0).sort((a, b) => a - b);
    interface Node {
      id: string;
      remaining: number;
      chosen: number[];
      start: number;
      edge: string;
      pruned: boolean;
      children: Node[];
    }
    let seq = 0;
    let capped = false;
    const build = (
      remaining: number,
      start: number,
      chosen: number[],
      edge: string,
      pruned = false,
    ): Node => {
      const node: Node = { id: `n${seq++}`, remaining, chosen, start, edge, pruned, children: [] };
      if (pruned || remaining === 0) return node;
      for (let i = start; i < cand.length; i++) {
        if (seq >= maxNodes) {
          capped = true;
          break;
        }
        if (cand[i] > remaining) {
          node.children.push(
            build(remaining - cand[i], i, [...chosen, cand[i]], `+${cand[i]}`, true),
          );
          break;
        }
        node.children.push(build(remaining - cand[i], i, [...chosen, cand[i]], `+${cand[i]}`));
      }
      return node;
    };
    const root = build(target, 0, [], '');
    const pos = layoutTree(
      root,
      (t) => t.children,
      (t) => t.id,
      { xGap: 52, yGap: 74 },
    );

    const rec = new FrameRecorder<EnumerationState>();
    const visible: Node[] = [root];
    const parent = new Map<string, Node>();
    const status = new Map<string, VisualState>();
    const results: string[] = [];

    const snap = (
      note: string,
      line: number,
      active: Node | null,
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
          label: t.pruned ? '✗' : String(t.remaining),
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
          dashed: t.pruned,
          state: onPath.has(t.id)
            ? 'active'
            : t.pruned
              ? 'removed'
              : status.get(t.id) === 'found'
                ? 'sorted'
                : 'default',
        }));
      const chosen = active?.chosen ?? [];
      return {
        state: {
          nodes,
          edges,
          current: chosen.map((v, i) => ({
            id: `c${i}`,
            value: v,
            state: 'active' as VisualState,
          })),
          results: [...results],
        },
        note,
        line,
        vars: {
          target,
          remaining: active?.remaining ?? target,
          chosen: `[${chosen.join(', ')}]`,
          found: results.length,
          ...vars,
        },
      };
    };

    rec.add(
      snap(
        `Goal: every combination of {${cand.join(', ')}} (each may be reused) that adds up to ${target}. Each node shows the amount still REMAINING. To avoid listing 2+3 and 3+2 twice, a branch only picks candidates ≥ the last one; candidates are sorted, so once one is too big, all later ones are too → prune.`,
        -1,
        root,
      ),
    );

    const walk = (t: Node) => {
      if (t.remaining === 0) {
        status.set(t.id, 'found');
        results.push(t.chosen.join(' + '));
        rec.add(
          snap(
            `Remaining is 0 → ${t.chosen.join(' + ')} = ${target} is a valid combination (#${results.length}).`,
            1,
            t,
          ),
        );
        return;
      }
      for (const child of t.children) {
        parent.set(child.id, t);
        visible.push(child);
        const c = child.chosen.at(-1)!;
        if (child.pruned) {
          status.set(child.id, 'removed');
          rec.add(
            snap(
              `Candidate ${c} > remaining ${t.remaining} – it overshoots, and every larger candidate would too, so prune this branch.`,
              3,
              t,
              { candidate: c },
            ),
          );
          continue;
        }
        rec.add(
          snap(
            `Pick ${c}: remaining ${t.remaining} − ${c} = ${child.remaining}. Go deeper.`,
            4,
            child,
            { candidate: c },
          ),
        );
        walk(child);
        status.set(child.id, status.get(child.id) === 'found' ? 'found' : 'visited');
        rec.add(
          snap(
            `Back at remaining ${t.remaining}: remove ${c} (backtrack) and try the next candidate.`,
            5,
            t,
            { undo: c },
          ),
        );
      }
    };
    walk(root);
    return finish(
      rec,
      snap(
        results.length
          ? `Found ${results.length} combination${results.length > 1 ? 's' : ''}: ${results.join(' | ')}.${capped ? ' (tree trimmed for display)' : ''}`
          : `No combination of {${cand.join(', ')}} reaches ${target}.`,
        0,
        null,
      ),
    );
  }

  // ── Word search ─────────────────────────────────────────────────
  wordSearch(boardIn: readonly string[], wordIn: string): Frame<GridSearchState>[] {
    const board = boardIn.map((r) => r.toUpperCase().split(''));
    const word = wordIn.toUpperCase();
    const R = board.length;
    const C = board[0]?.length ?? 0;
    const used: number[][] = Array.from({ length: R }, () => new Array<number>(C).fill(0));
    const rec = new FrameRecorder<GridSearchState>();
    let tries = 0;
    let backtracks = 0;
    let solved = false;
    let depth = 0;

    const snap = (
      note: string,
      line: number,
      head?: [number, number],
      probe?: [number, number, VisualState],
      vars: Vars = {},
    ): Frame<GridSearchState> => {
      const grid: MatrixCell[][] = board.map((row, r) =>
        row.map((ch, c) => {
          let state: VisualState = 'default';
          let sub: string | undefined;
          if (used[r][c]) {
            state = solved ? 'found' : 'frontier';
            sub = String(used[r][c]);
          }
          if (head && head[0] === r && head[1] === c && !solved) state = 'active';
          if (probe && probe[0] === r && probe[1] === c) state = probe[2];
          return { value: ch, state, sub };
        }),
      );
      return {
        state: { grid, tries, backtracks, solved, depth },
        note,
        line,
        vars: { word, matched: word.slice(0, depth) || '–', tries, backtracks, ...vars },
      };
    };

    rec.add(
      snap(
        `Goal: find "${word}" in the grid by moving up, down, left or right between neighbouring cells, using each cell at most once. Start from every cell; follow matching letters deeper and backtrack when the next letter doesn't fit.`,
        -1,
      ),
    );

    const dfs = (r: number, c: number, k: number): boolean => {
      tries++;
      used[r][c] = k + 1;
      depth = k + 1;
      if (k === word.length - 1) {
        solved = true;
        return true;
      }
      rec.add(
        snap(
          `'${board[r][c]}' at ${cellName(r, c)} matches letter ${k + 1} of "${word}". Mark it used and look for '${word[k + 1]}' next door.`,
          4,
          [r, c],
          undefined,
          { r, c, k },
        ),
      );
      for (const d of DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (nr < 0 || nc < 0 || nr >= R || nc >= C || used[nr][nc]) continue;
        if (board[nr][nc] !== word[k + 1]) {
          rec.add(
            snap(
              `${d.name}: '${board[nr][nc]}' ≠ '${word[k + 1]}' – no good.`,
              2,
              [r, c],
              [nr, nc, 'removed'],
              { want: word[k + 1] },
            ),
          );
          continue;
        }
        if (dfs(nr, nc, k + 1)) return true;
      }
      used[r][c] = 0;
      depth = k;
      backtracks++;
      rec.add(
        snap(
          `No neighbour continues the word from ${cellName(r, c)} – unmark it and backtrack.`,
          6,
          undefined,
          [r, c, 'removed'],
          { r, c },
        ),
      );
      return false;
    };

    outer: for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        if (board[r][c] !== word[0]) continue;
        rec.add(
          snap(
            `Start candidate ${cellName(r, c)}: '${board[r][c]}' equals the first letter.`,
            0,
            undefined,
            [r, c, 'compare'],
          ),
        );
        if (dfs(r, c, 0)) break outer;
      }
    }
    return finish(
      rec,
      solved
        ? snap(
            `Found "${word}"! The numbers show the order of the letters (${tries} cells tried, ${backtracks} backtracks).`,
            3,
          )
        : snap(
            `"${word}" is not in the grid – every start and every route was tried (${backtracks} backtracks).`,
            0,
          ),
    );
  }
}

/** Parses "A-B, B-C" into a circle-laid-out graph (max 10 vertices). */
export function parseColoringGraph(text: string): { graph?: PuzzleGraph; error?: string } {
  const parts = text
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return { error: 'Enter edges like "A-B, B-C, C-A".' };
  const edges: [string, string][] = [];
  const ids: string[] = [];
  for (const p of parts) {
    const m = /^([A-Za-z0-9]{1,2})\s*-\s*([A-Za-z0-9]{1,2})$/.exec(p);
    if (!m)
      return { error: `"${p}" is not an edge – write two vertex names joined by "-", e.g. A-B.` };
    const a = m[1].toUpperCase();
    const b = m[2].toUpperCase();
    if (a === b)
      return { error: `"${p}" connects a vertex to itself – it could never be coloured.` };
    if (edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) continue;
    edges.push([a, b]);
    for (const v of [a, b]) if (!ids.includes(v)) ids.push(v);
  }
  if (ids.length > 10)
    return {
      error: `That graph has ${ids.length} vertices – keep it to 10 so the search stays watchable.`,
    };
  const r = 140;
  const nodes = ids.map((id, i) => {
    const a = (i / ids.length) * Math.PI * 2 - Math.PI / 2;
    return { id, x: Math.round(200 + r * Math.cos(a)), y: Math.round(180 + r * Math.sin(a)) };
  });
  return { graph: { nodes, edges } };
}
