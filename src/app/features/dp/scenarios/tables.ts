import { InputError, parseInts, parseOneInt, parseText } from '../../../shared/input/parse';

export type TableTask = 'stairs' | 'lcs' | 'edit' | 'grid';

/** A small DP problem with its full solution, shared by the practice and the sandbox page. */
export interface TableProblem {
  readonly goal: string;
  readonly rule: string;
  readonly rows: readonly string[];
  readonly cols: readonly string[];
  readonly table: readonly (readonly number[])[];
  /** Cells that are given (borders). */
  given(r: number, c: number): boolean;
  /** Where the value of a cell comes from, with the numbers filled in. */
  explain(r: number, c: number): string;
  readonly params: Readonly<Record<string, unknown>>;
}

export const TABLE_TASKS: readonly { readonly id: TableTask; readonly label: string }[] = [
  { id: 'lcs', label: 'Common subsequence' },
  { id: 'edit', label: 'Edit distance' },
  { id: 'grid', label: 'Cheapest path' },
  { id: 'stairs', label: 'Climbing stairs' },
];

const header = (w: string) => ['∅', ...w];

export function tableProblem(v: Readonly<Record<string, string>>): TableProblem {
  const task = v['task'] as TableTask;
  if (task === 'stairs') {
    const n = parseOneInt(v['n'], 'the number of steps', 2, 14);
    const t = [1, 1];
    for (let i = 2; i <= n; i++) t.push(t[i - 1] + t[i - 2]);
    return {
      goal: `In how many ways can you climb ${n} steps, taking 1 or 2 at a time?`,
      rule: 'The last move was 1 or 2 steps, so add the two cells before.',
      rows: ['ways'],
      cols: t.map((_, i) => String(i)),
      table: [t],
      given: (_, c) => c < 2,
      explain: (_, c) => `${t[c - 1]} + ${t[c - 2]} = ${t[c]}`,
      params: { n },
    };
  }
  if (task === 'grid') {
    const rows = (v['grid'] ?? '')
      .split(/[;\n]+/)
      .filter((r) => r.trim())
      .map((r) => parseInts(r, { what: 'costs', maxCount: 6, lo: 0, hi: 99 }));
    if (rows.length < 2 || rows.length > 5 || rows.some((r) => r.length !== rows[0].length))
      throw new InputError('Enter 2 to 5 rows of equal length, separated by ";".');
    const t = rows.map((r) => [...r]);
    t.forEach((r, y) =>
      r.forEach((cost, x) => {
        const from = [y ? t[y - 1][x] : Infinity, x ? t[y][x - 1] : Infinity];
        t[y][x] = cost + (y || x ? Math.min(...from) : 0);
      }),
    );
    return {
      goal: 'What is the cheapest way from the top-left to the bottom-right, moving right or down?',
      rule: 'Own cost plus the cheaper of the cells above and to the left.',
      rows: rows.map((r, y) => `${y}: ${r.join(' ')}`),
      cols: rows[0].map((_, x) => String(x)),
      table: t,
      given: (r, c) => !r && !c,
      explain: (r, c) =>
        r && c
          ? `${rows[r][c]} + min(${t[r - 1][c]}, ${t[r][c - 1]}) = ${t[r][c]}`
          : `${rows[r][c]} + ${r ? t[r - 1][c] : t[r][c - 1]} = ${t[r][c]}`,
      params: { grid: rows },
    };
  }
  const a = parseText(v['a'], 'first word', 7).toUpperCase();
  const b = parseText(v['b'], 'second word', 7).toUpperCase();
  const edit = task === 'edit';
  const t = Array.from({ length: a.length + 1 }, (_, r) =>
    Array.from({ length: b.length + 1 }, (__, c) => (edit ? (r ? r : c) : 0)),
  );
  if (edit) for (let r = 0; r <= a.length; r++) t[r][0] = r;
  for (let r = 1; r <= a.length; r++)
    for (let c = 1; c <= b.length; c++) {
      const same = a[r - 1] === b[c - 1];
      t[r][c] = edit
        ? same
          ? t[r - 1][c - 1]
          : 1 + Math.min(t[r - 1][c - 1], t[r - 1][c], t[r][c - 1])
        : same
          ? t[r - 1][c - 1] + 1
          : Math.max(t[r - 1][c], t[r][c - 1]);
    }
  return {
    goal: edit
      ? `How many letters must be inserted, deleted or changed to turn ${a} into ${b}?`
      : `How long is the longest sequence of letters that ${a} and ${b} share in the same order?`,
    rule: edit
      ? 'Same letter: copy the diagonal. Otherwise 1 + the smallest of diagonal, above and left.'
      : 'Same letter: diagonal + 1. Otherwise the larger of above and left.',
    rows: header(a),
    cols: header(b),
    table: t,
    given: (r, c) => !r || !c,
    explain: (r, c) => {
      const [x, y] = [a[r - 1], b[c - 1]];
      const [d, up, left] = [t[r - 1][c - 1], t[r - 1][c], t[r][c - 1]];
      if (x === y)
        return `${x} = ${y}, so ${edit ? `copy the diagonal: ${d}` : `${d} + 1 = ${d + 1}`}`;
      return edit
        ? `${x} ≠ ${y}, so 1 + min(${d}, ${up}, ${left}) = ${t[r][c]}`
        : `${x} ≠ ${y}, so max(${up}, ${left}) = ${t[r][c]}`;
    },
    params: { a, b },
  };
}
