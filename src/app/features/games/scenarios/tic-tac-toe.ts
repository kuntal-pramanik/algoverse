import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { MatrixPanel, matrixPanel } from '../../../ui/scene-view/scene';

/** Squares 0–8, row by row; '.' is empty. */
export type Cell = 'X' | 'O' | '.';
export type Board = readonly Cell[];
export type Player = 'X' | 'O';

export const LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export const other = (p: Player): Player => (p === 'X' ? 'O' : 'X');

/** The player with three in a row, or null. */
export function winner(b: Board): Player | null {
  for (const [a, c, d] of LINES) if (b[a] !== '.' && b[a] === b[c] && b[a] === b[d]) return b[a];
  return null;
}

/** Empty squares, lowest first. */
export const moves = (b: Board): number[] => b.flatMap((c, i) => (c === '.' ? [i] : []));

export const play = (b: Board, square: number, p: Player): Board =>
  b.map((c, i) => (i === square ? p : c));

/** Who moves next: X always starts. */
export function toMove(b: Board): Player {
  const x = b.filter((c) => c === 'X').length;
  const o = b.filter((c) => c === 'O').length;
  return x === o ? 'X' : 'O';
}

/** Reads "XO./.X./O.." (9 squares of X, O and . – slashes and spaces are ignored). */
export function parseBoard(text: string | undefined, minEmpty = 1, maxEmpty = 9): Board {
  const t = (text ?? '').replace(/[\s/|,]/g, '').toUpperCase();
  if (!t) throw new InputError('Type the board first: 9 squares of X, O and ., e.g. X.O/.O./..X.');
  const bad = [...t].find((c) => !'XO.-_'.includes(c));
  if (bad)
    throw new InputError(`"${bad}" is not a square: use X, O and . (empty), e.g. X.O/.O./..X.`);
  if (t.length !== 9)
    throw new InputError(
      `The board needs exactly 9 squares (found ${t.length}), e.g. X.O/.O./..X.`,
    );
  const b = [...t].map((c): Cell => (c === 'X' || c === 'O' ? c : '.'));
  const x = b.filter((c) => c === 'X').length;
  const o = b.filter((c) => c === 'O').length;
  if (x !== o && x !== o + 1)
    throw new InputError(
      `X starts and the players take turns, so X has as many marks as O or one more (found X ${x}, O ${o}).`,
    );
  if (winner(b)) throw new InputError(`${winner(b)} has already won – leave the game unfinished.`);
  const empty = moves(b).length;
  if (empty < minEmpty) throw new InputError('The board is full: leave at least one empty square.');
  if (empty > maxEmpty)
    throw new InputError(
      `Please leave at most ${maxEmpty} empty squares so the search tree stays readable.`,
    );
  return b;
}

export const showBoard = (b: Board): string =>
  [0, 3, 6].map((r) => b.slice(r, r + 3).join('')).join('/');

/** 3 × 3 drawing; empty squares show their number (1–9). */
export function boardPanel(
  label: string,
  b: Board,
  mark: (square: number) => VisualState | undefined = () => undefined,
): MatrixPanel {
  return matrixPanel(
    label,
    [0, 1, 2].map((r) =>
      [0, 1, 2].map((c) => {
        const i = r * 3 + c;
        return b[i] === '.' ? String(i + 1) : b[i];
      }),
    ),
    (r, c) => mark(r * 3 + c) ?? (b[r * 3 + c] === '.' ? 'muted' : undefined),
    { cellSize: 48 },
  );
}

/** A random unfinished position with `empty` free squares. */
export function randomBoard(rand: () => number, empty: number): string {
  for (;;) {
    let b: Board = Array<Cell>(9).fill('.');
    let p: Player = 'X';
    let ok = true;
    for (let k = 0; k < 9 - empty; k++) {
      const free = moves(b);
      b = play(b, free[randomInt(rand, 0, free.length - 1)], p);
      p = other(p);
      if (winner(b)) {
        ok = false;
        break;
      }
    }
    if (ok) return showBoard(b);
  }
}
