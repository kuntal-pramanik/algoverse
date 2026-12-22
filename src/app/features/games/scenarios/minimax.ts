import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, plural, treePanel } from '../../../ui/scene-view/scene';
import {
  Board,
  Player,
  boardPanel,
  moves,
  other,
  parseBoard,
  play,
  randomBoard,
  toMove,
  winner,
} from './tic-tac-toe';

/** More empty squares make a tree too big to draw (6 empties: almost 2000 positions). */
const MAX_EMPTY = 5;

const MINIMAX_CODE = [
  'value(position, player):',
  '  game over: return +1 (X wins), −1 (O wins) or 0 (draw)',
  '  for every empty square: v ← value(position after the move)',
  '    X (MAX): best ← max(best, v)',
  '    O (MIN): best ← min(best, v)',
  'best move = the child of the start with the best value',
];

const ALPHA_BETA_CODE = [
  'value(position, player, α, β):',
  '  game over: return +1 (X wins), −1 (O wins) or 0 (draw)',
  '  for every empty square: v ← value(position after the move, α, β)',
  '    X (MAX): best ← max(best, v); α ← max(α, v)',
  '    O (MIN): best ← min(best, v); β ← min(β, v)',
  '    α ≥ β: stop – skip the remaining squares (prune)',
  'best move = the child of the start with the best value',
];

interface GameNode {
  readonly id: number;
  /** Square (0–8) played to reach this position; null for the start. */
  readonly square: number | null;
  /** Who played that square. */
  readonly by: Player | null;
  readonly children: GameNode[];
  value: number | null;
  pruned: boolean;
}

const show = (v: number): string => (v > 0 ? '+1' : v < 0 ? '−1' : '0');
const showBound = (v: number): string => (v === Infinity ? '+∞' : v === -Infinity ? '−∞' : show(v));
const outcome = (v: number): string => (v > 0 ? 'X wins' : v < 0 ? 'O wins' : 'a draw');

export interface GameValue {
  readonly value: number;
  /** Best first square (0–8). */
  readonly best: number;
  /** Positions looked at, the start included. */
  readonly nodes: number;
}

/** Plain minimax / alpha-beta without drawing (the run's own result, also used by specs). */
export function solve(board: Board, alphaBeta: boolean): GameValue {
  let nodes = 0;
  let best = -1;
  const value = (b: Board, p: Player, alpha: number, beta: number, top: boolean): number => {
    nodes++;
    const w = winner(b);
    if (w) return w === 'X' ? 1 : -1;
    const free = moves(b);
    if (!free.length) return 0;
    let v = p === 'X' ? -Infinity : Infinity;
    for (const sq of free) {
      const c = value(play(b, sq, p), other(p), alpha, beta, false);
      if (p === 'X' ? c > v : c < v) {
        v = c;
        if (top) best = sq;
      }
      if (p === 'X') alpha = Math.max(alpha, c);
      else beta = Math.min(beta, c);
      if (alphaBeta && alpha >= beta) break;
    }
    return v;
  };
  const v = value(board, toMove(board), -Infinity, Infinity, true);
  return { value: v, best, nodes };
}

export const MINIMAX: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'minimax',
  legend: [
    { state: 'active', label: 'Position being valued' },
    { state: 'path', label: 'Moves leading to it' },
    { state: 'visited', label: 'Value known' },
    { state: 'muted', label: 'Pruned – never looked at' },
    { state: 'found', label: 'Best line of play' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Search',
      kind: 'choice',
      default: 'minimax',
      options: [
        { id: 'minimax', label: 'Minimax' },
        { id: 'alphabeta', label: 'Alpha-beta' },
      ],
    },
    {
      id: 'board',
      label: `Board, row by row (X, O, . = empty; at most ${MAX_EMPTY} empty)`,
      kind: 'text',
      default: 'X.O/.O./..X',
      placeholder: 'X.O/.O./..X',
    },
  ],
  examples: [
    { label: 'Same position with alpha-beta', values: { mode: 'alphabeta' } },
    { label: 'O to move, endgame', values: { board: 'XOX/.O./X..', mode: 'minimax' } },
    { label: 'A sure draw', values: { board: 'XOX/.O./..X', mode: 'alphabeta' } },
  ],
  help: 'Squares are numbered 1–9 from the top left. X starts; whoever has fewer marks moves next. Values: +1 = X wins, −1 = O wins, 0 = draw, assuming both sides always play their best.',
  code: (v) => (v['mode'] === 'alphabeta' ? ALPHA_BETA_CODE : MINIMAX_CODE),
  random: (rand, v) => ({ ...v, board: randomBoard(rand, randomInt(rand, 2, MAX_EMPTY - 1)) }),
  run: (v) => {
    const ab = v['mode'] === 'alphabeta';
    const start = parseBoard(v['board'], 1, MAX_EMPTY);
    const first = toMove(start);
    const L = ab
      ? { leaf: 1, loop: 2, max: 3, min: 4, prune: 5, best: 6 }
      : { leaf: 1, loop: 2, max: 3, min: 4, prune: 2, best: 5 };
    let nextId = 0;
    const root: GameNode = {
      id: nextId++,
      square: null,
      by: null,
      children: [],
      value: null,
      pruned: false,
    };
    let board = start;
    let current: GameNode | null = root;
    const onPath = new Set<number>();
    const best = new Set<number>();
    let visited = 1;
    let pruned = 0;
    let lastSquare: number | null = null;

    const look = (n: GameNode): VisualState =>
      best.has(n.id)
        ? 'found'
        : n === current
          ? 'active'
          : onPath.has(n.id)
            ? 'path'
            : n.pruned
              ? 'muted'
              : n.value !== null
                ? 'visited'
                : 'default';
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'positions valued', value: visited },
        ...(ab ? [{ label: 'pruned', value: pruned }] : []),
        { label: 'to move at the start', value: first },
      ],
      panels: [
        boardPanel('board being looked at', board, (sq) =>
          sq === lastSquare
            ? 'new'
            : start[sq] === '.' && board[sq] !== '.'
              ? 'compare'
              : undefined,
        ),
        treePanel(
          'game tree (value under each position)',
          root,
          (n) => n.children,
          (n) => ({
            id: n.id,
            label: n.square === null ? 'start' : `${n.by}${n.square + 1}`,
            sub: n.pruned ? 'skip' : n.value === null ? '?' : show(n.value),
            state: look(n),
          }),
          { xGap: 46, yGap: 70, radius: 17 },
        ),
      ],
    }));

    t.snap(
      `Goal: find ${first}'s best move${ab ? ' while skipping branches that cannot change the answer' : ''}. Minimax imagines every possible continuation: at the end of a game the value is +1 (X wins), −1 (O wins) or 0 (draw). Going back up, X (MAX) picks the largest value and O (MIN) the smallest – each side assumes the other plays perfectly. ${ab ? 'Alpha-beta keeps two bounds: α = what MAX is already sure of, β = what MIN is already sure of. As soon as α ≥ β, the rest of a branch can be skipped.' : `With ${plural(moves(start).length, 'empty square')}, that can mean hundreds of positions.`}`,
      -1,
      { 'to move': first, empty: moves(start).length },
    );

    const value = (
      node: GameNode,
      b: Board,
      p: Player,
      alpha: number,
      beta: number,
      depth: number,
    ): number => {
      board = b;
      current = node;
      lastSquare = node.square;
      const w = winner(b);
      const free = moves(b);
      if (w || !free.length) {
        node.value = w === 'X' ? 1 : w === 'O' ? -1 : 0;
        t.snap(
          `${node.by}${(node.square ?? 0) + 1}: ${w ? `${w} has three in a row – the game is over` : 'the board is full – the game is over'}, value ${show(node.value)} (${outcome(node.value)}).`,
          L.leaf,
          { depth, value: show(node.value) },
        );
        return node.value;
      }
      const maxing = p === 'X';
      t.snap(
        `${node.square === null ? 'The start position' : `After ${node.by} plays ${node.square + 1}`}: ${p} moves next and can choose ${free.map((s) => s + 1).join(', ')}. ${p} is ${maxing ? 'MAX: it wants the largest value' : 'MIN: it wants the smallest value'}, so look at every choice first.${ab ? ` Window α = ${showBound(alpha)}, β = ${showBound(beta)}.` : ''}`,
        L.loop,
        ab
          ? { depth, player: p, α: showBound(alpha), β: showBound(beta) }
          : { depth, player: p, choices: free.length },
      );
      let bestValue = maxing ? -Infinity : Infinity;
      for (let k = 0; k < free.length; k++) {
        const sq = free[k];
        const child: GameNode = {
          id: nextId++,
          square: sq,
          by: p,
          children: [],
          value: null,
          pruned: false,
        };
        node.children.push(child);
        visited++;
        onPath.add(node.id);
        const c = value(child, play(b, sq, p), other(p), alpha, beta, depth + 1);
        onPath.delete(node.id);
        const before = bestValue;
        bestValue = maxing ? Math.max(bestValue, c) : Math.min(bestValue, c);
        if (maxing) alpha = Math.max(alpha, c);
        else beta = Math.min(beta, c);
        board = b;
        current = node;
        lastSquare = node.square;
        node.value = bestValue;
        t.snap(
          `Back at ${node.square === null ? 'the start' : `${node.by}${node.square + 1}`}: ${p} playing ${sq + 1} is worth ${show(c)}. ${maxing ? 'max' : 'min'}(${showBound(before)}, ${show(c)}) = ${show(bestValue)}${ab ? `; now α = ${showBound(alpha)}, β = ${showBound(beta)}` : ''}.`,
          maxing ? L.max : L.min,
          ab
            ? {
                square: sq + 1,
                v: show(c),
                best: show(bestValue),
                α: showBound(alpha),
                β: showBound(beta),
              }
            : { square: sq + 1, v: show(c), best: show(bestValue) },
        );
        if (ab && alpha >= beta && k < free.length - 1) {
          const rest = free.slice(k + 1);
          for (const r of rest) {
            node.children.push({
              id: nextId++,
              square: r,
              by: p,
              children: [],
              value: null,
              pruned: true,
            });
            pruned++;
          }
          t.snap(
            `α = ${showBound(alpha)} ≥ β = ${showBound(beta)}: ${maxing ? `X can already get ${show(bestValue)} here, but O has a better choice higher up` : `O can already hold X to ${show(bestValue)} here, but X has a better choice higher up`}, so this position will never be reached in best play. Skip ${rest.length === 1 ? 'square' : 'squares'} ${rest.map((s) => s + 1).join(', ')} without looking.`,
            L.prune,
            { α: showBound(alpha), β: showBound(beta), skipped: rest.length },
          );
          break;
        }
      }
      return bestValue;
    };

    const result = value(root, start, first, -Infinity, Infinity, 0);
    // best line: follow the first child that has the parent's value
    current = null;
    let n: GameNode | undefined = root;
    let line = start;
    const moveList: string[] = [];
    while (n) {
      best.add(n.id);
      if (n.square !== null) {
        line = play(line, n.square, n.by!);
        moveList.push(`${n.by}${n.square + 1}`);
      }
      const want: number | null = n.value;
      n = n.children.find((c) => !c.pruned && c.value === want);
    }
    board = line;
    lastSquare = null;
    const bestSquare = root.children.find((c) => !c.pruned && c.value === result)!.square!;
    const full = solve(start, false).nodes;
    return t.finish(
      `${first}'s best move is square ${bestSquare + 1}; with best play on both sides the game ends in ${outcome(result)} (value ${show(result)}). Best line: ${moveList.join(' → ')}. ${ab ? `Alpha-beta valued ${visited} positions and skipped ${plural(pruned, 'branch', 'branches')}; plain minimax needs ${full} for the same answer.` : `Minimax valued all ${visited} positions. Alpha-beta gives the same answer with fewer – try it.`}`,
      L.best,
      { best: bestSquare + 1, value: show(result), positions: visited, pruned },
    );
  },
};
