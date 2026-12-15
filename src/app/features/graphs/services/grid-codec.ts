import { EMPTY, GridSpec, WALL, WEIGHT } from '../models/pathfinding';

const CODE: Readonly<Record<number, string>> = { [EMPTY]: 'e', [WALL]: 'w', [WEIGHT]: 'h' };
const KIND: Readonly<Record<string, number>> = { e: EMPTY, w: WALL, h: WEIGHT };

/** Cells as run lengths, e.g. `11e1w23e` – short enough to travel in a link. */
export function encodeCells(cells: readonly number[]): string {
  let out = '';
  for (let i = 0; i < cells.length;) {
    let j = i;
    while (j < cells.length && cells[j] === cells[i]) j++;
    out += `${j - i}${CODE[cells[i]]}`;
    i = j;
  }
  return out;
}

/** Rebuilds a grid from a link; null when anything about it is not valid. */
export function decodeGrid(
  rows: number,
  cols: number,
  text: string,
  start: number,
  end: number,
): GridSpec | null {
  if (!/^(\d{1,4}[ewh])+$/.test(text)) return null;
  const size = rows * cols;
  const cells: number[] = [];
  for (const [, n, kind] of text.matchAll(/(\d+)([ewh])/g)) {
    if (cells.length + Number(n) > size) return null;
    for (let i = 0; i < Number(n); i++) cells.push(KIND[kind]);
  }
  const free = (i: number) => Number.isInteger(i) && i >= 0 && i < size && cells[i] !== WALL;
  if (cells.length !== size || start === end || !free(start) || !free(end)) return null;
  return { rows, cols, cells, start, end };
}
