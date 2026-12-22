import { Attempt, Exercise, PracticeScenario } from '../../../layout/practice-page/practice';
import { randomInt } from '../../../shared/random/seeded-random';
import { Scene, matrixPanel } from '../../../ui/scene-view/scene';
import { TABLE_TASKS, TableProblem, tableProblem } from './tables';

/** Fill a DP table cell by cell. */
class TableExercise implements Exercise {
  private readonly open: (readonly [number, number])[];
  private at = 0;

  constructor(private readonly p: TableProblem) {
    this.open = p.table.flatMap((row, r) =>
      row.flatMap((_, c) => (p.given(r, c) ? [] : [[r, c] as const])),
    );
  }

  question(): string | null {
    const cell = this.open[this.at];
    if (!cell) return null;
    const [r, c] = cell;
    const where =
      this.p.rows.length === 1
        ? `column ${c}`
        : `row "${this.p.rows[r]}", column "${this.p.cols[c]}"`;
    return `${this.at ? '' : this.p.goal + ' '}What belongs in ${where} (marked with ?)`;
  }

  solution(): string {
    const [r, c] = this.open[this.at];
    return String(this.p.table[r][c]);
  }

  answer(given: string): Attempt {
    const [r, c] = this.open[this.at];
    if (!/^-?\d+$/.test(given)) return { right: false, note: 'Type a whole number.' };
    if (Number(given) !== this.p.table[r][c])
      return { right: false, note: `Not ${given}. ${this.p.rule}` };
    this.at++;
    return { right: true, note: `Right: ${this.p.explain(r, c)}.` };
  }

  summary(): string {
    const last = this.p.table[this.p.table.length - 1];
    return `The table is full, and its last cell is the answer: ${last[last.length - 1]}.`;
  }

  view(): Scene {
    const cell = this.open[this.at];
    const filled = (r: number, c: number) =>
      this.p.given(r, c) || this.open.findIndex(([y, x]) => y === r && x === c) < this.at;
    return {
      panels: [
        matrixPanel(
          'table',
          this.p.table.map((row, r) =>
            row.map((x, c) => (filled(r, c) ? x : cell?.[0] === r && cell[1] === c ? '?' : '')),
          ),
          (r, c) =>
            cell?.[0] === r && cell[1] === c
              ? 'active'
              : !cell && r === this.p.table.length - 1 && c === this.p.cols.length - 1
                ? 'found'
                : this.p.given(r, c)
                  ? 'muted'
                  : filled(r, c)
                    ? 'visited'
                    : undefined,
          { rows: this.p.rows, cols: this.p.cols },
        ),
      ],
    };
  }
}

export const DP_PRACTICE: PracticeScenario = {
  kind: 'practice',
  topicId: 'dp-practice',
  answerBy: 'type',
  legend: [
    { state: 'active', label: 'Your turn' },
    { state: 'visited', label: 'Filled' },
    { state: 'muted', label: 'Given' },
    { state: 'found', label: 'Answer' },
  ],
  fields: [
    { id: 'task', label: 'Problem', kind: 'choice', default: 'lcs', options: TABLE_TASKS },
    { id: 'a', label: 'First word', kind: 'text', default: 'CAT' },
    { id: 'b', label: 'Second word', kind: 'text', default: 'CART' },
    {
      id: 'grid',
      label: 'Costs (rows separated by ;)',
      kind: 'text',
      default: '1 3 1; 1 5 1; 4 2 1',
    },
    { id: 'n', label: 'Steps', kind: 'number', default: '7', min: 2, max: 14 },
  ],
  help: 'The words belong to the first two problems, the costs to "Cheapest path" and the steps to "Climbing stairs". Nothing is scored or saved.',
  random: (rand) => {
    const word = () =>
      Array.from({ length: randomInt(rand, 3, 4) }, () => 'ABC'[randomInt(rand, 0, 2)]).join('');
    return {
      a: word(),
      b: word(),
      grid: Array.from({ length: 3 }, () =>
        Array.from({ length: 4 }, () => randomInt(rand, 1, 9)).join(' '),
      ).join('; '),
      n: String(randomInt(rand, 5, 10)),
    };
  },
  create: (v) => new TableExercise(tableProblem(v)),
};
