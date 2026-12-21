import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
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

/** Iterations told step by step; later ones get one frame each. */
const DETAILED = 8;
/** Frames for the remaining iterations. */
const BATCHES = 40;
const C = Math.SQRT2;

const CODE = [
  'repeat for every iteration:',
  '  select: from the start, go to the child with the largest UCB1 until a node has untried moves',
  '    UCB1 = wins / visits + c · √(ln(parent visits) / visits)',
  '  expand: add one untried move as a new node',
  '  simulate: play random moves until the game ends',
  '  back up: every node on the way gets +1 visit and the result as wins',
  'play the move that was visited most often',
];

interface McNode {
  readonly id: number;
  readonly square: number | null;
  /** Who played `square`; wins are counted for this player. */
  readonly by: Player | null;
  readonly board: Board;
  readonly parent: McNode | null;
  readonly children: McNode[];
  readonly untried: number[];
  visits: number;
  wins: number;
}

/** Wins for `p` in a finished game: 1, ½ for a draw, 0. */
const score = (w: Player | null, p: Player | null): number => (w === null ? 0.5 : w === p ? 1 : 0);
const fmt = (x: number): string => String(Math.round(x * 100) / 100);
const ucb = (n: McNode, parentVisits: number): number =>
  n.wins / n.visits + C * Math.sqrt(Math.log(parentVisits) / n.visits);

export const MCTS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'mcts',
  legend: [
    { state: 'path', label: 'Selected path' },
    { state: 'new', label: 'Just added (expanded)' },
    { state: 'compare', label: 'Random playout' },
    { state: 'visited', label: 'Updated by the back-up' },
    { state: 'found', label: 'Most visited move' },
  ],
  fields: [
    {
      id: 'board',
      label: 'Board, row by row (X, O, . = empty)',
      kind: 'text',
      default: 'X.O/.O./..X',
      placeholder: 'X.O/.O./..X',
    },
    {
      id: 'iterations',
      label: 'Iterations (playouts)',
      kind: 'number',
      default: '60',
      min: 1,
      max: 300,
    },
    { id: 'seed', label: 'Random seed', kind: 'number', default: '7', min: 1, max: 999 },
  ],
  examples: [
    { label: 'Too few playouts', values: { iterations: '6' } },
    { label: 'Empty board', values: { board: '.........', iterations: '120', seed: '3' } },
    { label: 'A win in one', values: { board: 'XX./OO./...', iterations: '40' } },
  ],
  help: 'Squares are numbered 1–9 from the top left; X starts, whoever has fewer marks moves next. A node shows wins / visits, counted for the player who made that move (a draw counts ½).',
  code: () => CODE,
  random: (rand, v) => ({
    ...v,
    board: randomBoard(rand, randomInt(rand, 3, 9)),
    iterations: String(randomInt(rand, 10, 120)),
    seed: String(randomInt(rand, 1, 999)),
  }),
  run: (v) => {
    const start = parseBoard(v['board']);
    const iterations = parseOneInt(v['iterations'], 'the number of iterations', 1, 300);
    const seed = parseOneInt(v['seed'], 'the seed', 1, 999);
    const rand = seededRandom(seed * 7919);
    const first = toMove(start);
    let nextId = 0;
    const make = (parent: McNode | null, square: number | null, board: Board): McNode => ({
      id: nextId++,
      square,
      by: square === null ? null : other(toMove(board)),
      board,
      parent,
      children: [],
      untried: winner(board) ? [] : moves(board),
      visits: 0,
      wins: 0,
    });
    const root = make(null, null, start);
    let marks = new Map<number, VisualState>();
    let shown: Board = start;
    let playout: number[] = [];
    let done = 0;

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'iterations', value: `${done} / ${iterations}` },
        { label: 'nodes in the tree', value: nextId },
        { label: 'to move', value: first },
      ],
      panels: [
        boardPanel('board of the current playout', shown, (sq) =>
          playout.includes(sq)
            ? 'compare'
            : start[sq] === '.' && shown[sq] !== '.'
              ? 'path'
              : undefined,
        ),
        treePanel(
          'search tree (wins / visits)',
          root,
          (n) => n.children,
          (n) => ({
            id: n.id,
            label: n.square === null ? 'start' : `${n.by}${n.square + 1}`,
            sub: n.square === null ? `${n.visits} visits` : `${fmt(n.wins)}/${n.visits}`,
            state: marks.get(n.id) ?? 'default',
          }),
          { xGap: 50, yGap: 72, radius: 18 },
        ),
      ],
    }));

    t.snap(
      `Goal: choose a move for ${first} without searching every continuation. Monte Carlo tree search learns by trial: it plays many quick random games (playouts) and grows a tree of the moves that look promising. Each iteration has four steps – select, expand, simulate, back up. UCB1 balances exploiting moves that won often and exploring moves that were tried rarely (c = √2 ≈ 1.41).`,
      -1,
      { iterations, c: '1.41' },
    );

    // after the detailed ones, show at most about BATCHES frames
    const step = Math.max(1, Math.ceil((iterations - DETAILED) / BATCHES));
    let tally = { X: 0, O: 0, draw: 0 };
    for (let it = 1; it <= iterations; it++) {
      const detailed = it <= DETAILED;
      if (!detailed && (it - DETAILED - 1) % step === 0) {
        marks = new Map();
        tally = { X: 0, O: 0, draw: 0 };
      }
      if (detailed) marks = new Map();
      playout = [];
      // 1. select
      let node = root;
      const choices: string[] = [];
      while (node.untried.length === 0 && node.children.length) {
        const parent = node;
        let best = parent.children[0];
        for (const c of parent.children)
          if (ucb(c, parent.visits) > ucb(best, parent.visits)) best = c;
        choices.push(
          `${best.by}${best.square! + 1}: ${fmt(best.wins)}/${best.visits} + 1.41·√(ln ${parent.visits} / ${best.visits}) = ${fmt(ucb(best, parent.visits))}`,
        );
        node = best;
        marks.set(node.id, 'path');
      }
      marks.set(root.id, 'path');
      shown = node.board;
      if (detailed)
        t.snap(
          `Iteration ${it} – select: ${choices.length ? `walk down by the largest UCB1: ${choices.join('; ')}.` : 'the start still has untried moves, so stop right there.'} ${node.untried.length ? `This node has untried moves: ${node.untried.map((s) => s + 1).join(', ')}.` : 'This position is already finished.'}`,
          choices.length ? 2 : 1,
          { iteration: it, depth: choices.length },
        );
      // 2. expand
      const expanded = node.untried.length > 0;
      if (expanded) {
        const k = randomInt(rand, 0, node.untried.length - 1);
        const sq = node.untried.splice(k, 1)[0];
        const p = toMove(node.board);
        const child = make(node, sq, play(node.board, sq, p));
        node.children.push(child);
        node = child;
        marks.set(node.id, 'new');
        shown = node.board;
        if (detailed)
          t.snap(
            `Expand: add the untried move ${p}${sq + 1} as a new node (0 / 0) – the tree grows by one node per iteration.`,
            3,
            { added: `${p}${sq + 1}` },
          );
      }
      // 3. simulate
      let b = node.board;
      while (!winner(b) && moves(b).length) {
        const free = moves(b);
        const sq = free[randomInt(rand, 0, free.length - 1)];
        b = play(b, sq, toMove(b));
        playout.push(sq);
      }
      const w = winner(b);
      shown = b;
      if (detailed)
        t.snap(
          playout.length
            ? `Simulate: play randomly from here – ${playout.map((s) => s + 1).join(', ')} – until the game ends: ${w ? `${w} wins` : 'a draw'}. Random games are poor play, but many of them still tell good moves from bad ones.`
            : `Simulate: the position is already over (${w ? `${w} has won` : 'a draw'}), so no random moves are needed.`,
          4,
          { result: w ? `${w} wins` : 'draw', 'random moves': playout.length },
        );
      // 4. back up
      const updated: string[] = [];
      for (let n: McNode | null = node; n; n = n.parent) {
        n.visits++;
        n.wins += score(w, n.by);
        if (detailed || !marks.has(n.id) || marks.get(n.id) === 'path') marks.set(n.id, 'visited');
        if (n.square !== null) updated.push(`${n.by}${n.square + 1} → ${fmt(n.wins)}/${n.visits}`);
      }
      done = it;
      tally[w ?? 'draw']++;
      if (detailed)
        t.snap(
          `Back up: every node on the path gets one more visit, and a win for the player who made its move (½ for a draw): ${updated.join(', ')}.`,
          5,
          { iteration: it, result: w ? `${w} wins` : 'draw' },
        );
      else if ((it - DETAILED) % step === 0 || it === iterations) {
        const from = it - ((it - DETAILED - 1) % step);
        t.snap(
          from === it
            ? `Iteration ${it}: ${choices.length ? `selected ${choices.map((c) => c.split(':')[0]).join(' → ')}, ` : ''}${expanded ? 'expanded one move, ' : ''}random game ended ${w ? `with ${w} winning` : 'in a draw'}; ${updated.join(', ') || 'the start'} updated.`
            : `Iterations ${from}–${it}: the same four steps ${it - from + 1} times. The random games ended with X winning ${tally.X}, O winning ${tally.O} and ${plural(tally.draw, 'draw')}; the nodes they passed are highlighted. Visits pile up under the moves with the best results.`,
          5,
          { iterations: `${from}–${it}`, 'X wins': tally.X, 'O wins': tally.O, draws: tally.draw },
        );
      }
    }

    marks = new Map();
    playout = [];
    let best = root.children[0];
    for (const c of root.children) if (c.visits > best.visits) best = c;
    marks.set(root.id, 'found');
    marks.set(best.id, 'found');
    shown = best.board;
    const ranking = [...root.children]
      .sort((a, b) => b.visits - a.visits || a.square! - b.square!)
      .map((c) => `${c.square! + 1} (${fmt(c.wins)}/${c.visits})`);
    return t.finish(
      `After ${plural(iterations, 'iteration')} ${first} plays square ${best.square! + 1}: it was visited most often – ${ranking.join(', ')}. The most visited move is safer than the one with the best average, which may rest on a few lucky playouts. The tree holds ${plural(nextId, 'node')}; full minimax would value every position. More iterations make the choice more reliable.`,
      6,
      {
        best: best.square! + 1,
        visits: root.children.map((c) => c.visits).join(', '),
        rootVisits: root.visits,
      },
    );
  },
};
