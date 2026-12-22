import { ScenarioField } from '../../../layout/scenario-page/scenario';
import { VisualState } from '../../../shared/visual/visual-state';
import { MatrixPanel, matrixPanel } from '../../../ui/scene-view/scene';
import { oneLineProgram, sourceText } from './mini';

const NBSP = '\u00a0';

/** The program's lines, indented by brace depth. */
export function prettyLines(text: string | undefined): string[] {
  let depth = 0;
  return sourceText(text)
    .split('\n')
    .map((raw) => {
      const line = raw.trim();
      const closing = line.startsWith('}') ? 1 : 0;
      const out = NBSP.repeat(2 * Math.max(0, depth - closing)) + line;
      depth += (line.match(/{/g) ?? []).length - (line.match(/}/g) ?? []).length;
      return out;
    });
}

/** The source code, one row per line; `mark` colours lines (numbered from 1). */
export function sourcePanel(
  lines: readonly string[],
  mark: (line: number) => VisualState | undefined,
  label = 'program',
): MatrixPanel {
  return matrixPanel(
    label,
    lines.map((l) => [l || NBSP]),
    (r) => mark(r + 1),
    { rows: lines.map((_, i) => String(i + 1)), cellSize: 230 },
  );
}

/** A list of instructions (three-address code, bytecode), numbered from 0. */
export function codePanel(
  label: string,
  code: readonly string[],
  mark: (i: number) => VisualState | undefined,
  rows?: readonly string[],
  width = 200,
): MatrixPanel {
  return matrixPanel(
    label,
    code.map((c) => [c]),
    (r) => mark(r),
    { rows: rows ?? code.map((_, i) => String(i)), cellSize: width },
  );
}

export const PROGRAM_HELP =
  'A small language: let x = 1;  x = x + 1;  print x;  if (x > 0) { … } else { … }  while (x < 9) { … }. Numbers are whole numbers; true, false, && || ! and comparisons work too. Write ⏎ for a new line.';

export const programField = (program: string): ScenarioField => ({
  id: 'program',
  label: 'Program',
  kind: 'text',
  default: oneLineProgram(program),
});
