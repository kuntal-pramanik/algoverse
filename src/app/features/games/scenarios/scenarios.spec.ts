import { defaultsOf } from '../../../layout/scenario-page/scenario';
import { seededRandom } from '../../../shared/random/seeded-random';
import { MCTS } from './mcts';
import { MINIMAX, solve } from './minimax';
import {
  Board,
  Player,
  moves,
  other,
  parseBoard,
  play,
  randomBoard,
  toMove,
  winner,
} from './tic-tac-toe';

/** Value for X by brute force, with no shortcuts. */
function brute(b: Board, p: Player): number {
  const w = winner(b);
  if (w) return w === 'X' ? 1 : -1;
  const free = moves(b);
  if (!free.length) return 0;
  const vals = free.map((s) => brute(play(b, s, p), other(p)));
  return p === 'X' ? Math.max(...vals) : Math.min(...vals);
}

const run = (values: Record<string, string>) => {
  if (MINIMAX.kind !== 'algorithm') throw new Error();
  return MINIMAX.run({ ...defaultsOf(MINIMAX), ...values }).at(-1)!.vars!;
};

describe('games scenarios', () => {
  it('minimax and alpha-beta agree with brute force, and alpha-beta looks at fewer positions', () => {
    const rand = seededRandom(11);
    for (let i = 0; i < 40; i++) {
      const text = randomBoard(rand, 1 + (i % 5));
      const b = parseBoard(text);
      const want = brute(b, toMove(b));
      const mm = run({ board: text, mode: 'minimax' });
      const ab = run({ board: text, mode: 'alphabeta' });
      const show = want > 0 ? '+1' : want < 0 ? '−1' : '0';
      expect(mm['value'], text).toBe(show);
      expect(ab['value'], text).toBe(show);
      expect(mm['positions']).toBe(solve(b, false).nodes);
      expect(ab['positions']).toBe(solve(b, true).nodes);
      expect(ab['positions'] as number).toBeLessThanOrEqual(mm['positions'] as number);
      // the best move really reaches the value
      const best = (mm['best'] as number) - 1;
      expect(brute(play(b, best, toMove(b)), other(toMove(b)))).toBe(want);
    }
  });

  it('blocks the threat in the opening example', () => {
    expect(run({})['best']).toBe(7);
    expect(run({})['value']).toBe('+1');
  });

  it('rejects impossible boards', () => {
    expect(() => parseBoard('XXX/OO./...')).toThrow(/already won/);
    expect(() => parseBoard('XX./.../...')).toThrow(/takes turns|turns/);
    expect(() => parseBoard('X........', 1, 5)).toThrow(/at most 5/);
  });

  it('MCTS visits add up and many playouts find a win in one', () => {
    if (MCTS.kind !== 'algorithm') throw new Error();
    for (const seed of [1, 2, 3, 4]) {
      const vars = MCTS.run({
        ...defaultsOf(MCTS),
        board: 'XX./OO./...',
        iterations: '200',
        seed: String(seed),
      }).at(-1)!.vars!;
      expect(vars['best']).toBe(3);
      expect(vars['rootVisits']).toBe(200);
      const sum = String(vars['visits'])
        .split(', ')
        .reduce((s, x) => s + Number(x), 0);
      expect(sum).toBe(200);
    }
  });
});
