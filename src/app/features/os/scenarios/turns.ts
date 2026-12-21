import { ScenarioField } from '../../../layout/scenario-page/scenario';
import { InputError, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellsPanel, MatrixPanel, matrixPanel } from '../../../ui/scene-view/scene';

/** Who runs next, chosen by the learner: one letter per step. */
export const turnsField = (value: string, names: string): ScenarioField => ({
  id: 'turns',
  label: `Order of the steps (${names})`,
  kind: 'text',
  default: value,
});

/** Reads `A B A` or `ABA`; every letter must be one of `names`. */
export function parseTurns(text: string | undefined, names: string, max = 30): string[] {
  const turns = [
    ...parseText((text ?? '').toUpperCase().replace(/[\s,;]+/g, ''), 'order of the steps', max),
  ];
  const bad = turns.find((x) => !names.includes(x));
  if (bad)
    throw new InputError(
      `"${bad}" is not one of ${[...names].join(', ')}. Write for example ${names}${names}.`,
    );
  return turns;
}

export const randomTurns = (rand: () => number, names: string, n: number): string =>
  Array.from({ length: n }, () => names[randomInt(rand, 0, names.length - 1)]).join('');

/** The chosen order as a row of boxes. */
export const turnsPanel = (turns: readonly string[], now: number): CellsPanel => ({
  kind: 'cells',
  label: 'who runs',
  size: 34,
  cells: turns.map((x, i) => ({
    id: i,
    value: x,
    state: i === now ? 'active' : i < now ? 'visited' : 'default',
  })),
});

/** One column per thread and one row per program line; shows where every thread is. */
export const programPanel = (
  names: readonly string[],
  lines: readonly string[],
  at: (thread: number) => number,
  colour: (thread: number) => VisualState,
): MatrixPanel =>
  matrixPanel(
    'where each thread is',
    lines.map((_, l) => names.map((_, k) => (at(k) > l ? '✓' : at(k) === l ? '▶' : ''))),
    (l, k) => (at(k) === l ? colour(k) : at(k) > l ? 'visited' : undefined),
    { rows: lines, cols: names, cellSize: 44 },
  );
