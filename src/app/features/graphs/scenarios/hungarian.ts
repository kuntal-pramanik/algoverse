import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';

const CODE = [
  "subtract each row's smallest value from that row",
  "subtract each column's smallest value from that column",
  'cover all zeros with as few lines (rows or columns) as possible',
  'if lines = n: n zeros in different rows and columns exist → go to the last line',
  'k = smallest value not covered by a line',
  'subtract k from every uncovered value, add k where two lines cross; back to line 3',
  'pick one zero in every row and column: that is the cheapest assignment',
];

/** At most this many rounds of "cover and adjust" (n − 1 always suffice in theory per new line). */
const MAX_ROUNDS = 40;

/** Reads "9 2 7; 6 4 3; 5 8 1" as a square matrix. */
export function parseCostMatrix(text: string | undefined): number[][] {
  const t = parseText(text, 'cost matrix', 400);
  const rows = t
    .split(/[;\n|]+/)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r, i) => parseInts(r, { what: `costs in row ${i + 1}`, maxCount: 6, lo: 0, hi: 99 }));
  const n = rows.length;
  if (n < 2) throw new InputError('Enter at least 2 rows, separated by semicolons: 9 2; 6 4.');
  if (n > 6)
    throw new InputError('Please use at most 6 rows (workers) so the table stays readable.');
  const bad = rows.findIndex((r) => r.length !== n);
  if (bad >= 0)
    throw new InputError(
      `Row ${bad + 1} has ${plural(rows[bad].length, 'value')}, but the matrix needs ${n} per row (as many jobs as workers).`,
    );
  return rows;
}

/** Maximum matching on the zero cells; `matchCol[c]` is the row given column c, or −1. */
function zeroMatching(m: readonly (readonly number[])[]): number[] {
  const n = m.length;
  const matchCol = new Array<number>(n).fill(-1);
  const tryRow = (r: number, seen: boolean[]): boolean => {
    for (let c = 0; c < n; c++) {
      if (m[r][c] !== 0 || seen[c]) continue;
      seen[c] = true;
      if (matchCol[c] < 0 || tryRow(matchCol[c], seen)) {
        matchCol[c] = r;
        return true;
      }
    }
    return false;
  };
  for (let r = 0; r < n; r++) tryRow(r, new Array<boolean>(n).fill(false));
  return matchCol;
}

/** Fewest lines covering every zero (König): rows and columns to cover, plus a matching. */
export function coverZeros(m: readonly (readonly number[])[]): {
  rows: boolean[];
  cols: boolean[];
  matchCol: number[];
} {
  const n = m.length;
  const matchCol = zeroMatching(m);
  const matchRow = new Array<number>(n).fill(-1);
  matchCol.forEach((r, c) => r >= 0 && (matchRow[r] = c));
  const seenRow = new Array<boolean>(n).fill(false);
  const seenCol = new Array<boolean>(n).fill(false);
  const visit = (r: number) => {
    seenRow[r] = true;
    for (let c = 0; c < n; c++)
      if (m[r][c] === 0 && !seenCol[c]) {
        seenCol[c] = true;
        const r2 = matchCol[c];
        if (r2 >= 0 && !seenRow[r2]) visit(r2);
      }
  };
  for (let r = 0; r < n; r++) if (matchRow[r] < 0) visit(r);
  return { rows: seenRow.map((s) => !s), cols: seenCol, matchCol };
}

/** The cheapest total by trying all n! assignments (for checks; costs may be negative). */
export function bruteForceAssignment(cost: readonly (readonly number[])[]): number {
  const n = cost.length;
  let best = Infinity;
  const used = new Array<boolean>(n).fill(false);
  const go = (r: number, sum: number) => {
    if (r === n) {
      best = Math.min(best, sum);
      return;
    }
    for (let c = 0; c < n; c++)
      if (!used[c]) {
        used[c] = true;
        go(r + 1, sum + cost[r][c]);
        used[c] = false;
      }
  };
  go(0, 0);
  return best;
}

export const HUNGARIAN: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'hungarian',
  legend: [
    { state: 'active', label: 'Smallest value being subtracted' },
    { state: 'visited', label: 'Covered by one line' },
    { state: 'frontier', label: 'Covered by two lines' },
    { state: 'compare', label: 'Smallest uncovered value k' },
    { state: 'found', label: 'Chosen zero / assignment' },
  ],
  fields: [
    {
      id: 'goal',
      label: 'Goal',
      kind: 'choice',
      default: 'min',
      options: [
        { id: 'min', label: 'Lowest total cost' },
        { id: 'max', label: 'Highest total profit' },
      ],
    },
    {
      id: 'matrix',
      label: 'Matrix: row = worker, column = job (rows split by ;)',
      kind: 'text',
      default: '82 83 69 92; 77 37 49 92; 11 69 5 86; 8 9 98 23',
    },
  ],
  examples: [
    { label: 'Done after reducing', values: { matrix: '9 2 7 8; 6 4 3 7; 5 8 1 8; 7 6 9 4' } },
    {
      label: 'Three lines are not enough',
      values: { matrix: '1 2 3 4; 2 4 6 8; 3 6 9 12; 4 8 12 16' },
    },
    {
      label: 'Five workers',
      values: { matrix: '7 3 9 2 8; 4 6 1 7 5; 9 2 8 6 3; 3 7 4 9 1; 6 5 7 3 4' },
    },
  ],
  help: 'Subtracting the same number from a whole row (or column) changes every assignment by that number, so the best assignment stays the best. The algorithm subtracts until n zeros sit in different rows and columns – those zeros are the answer.',
  code: () => CODE,
  random: (rand, v) => {
    const n = randomInt(rand, 3, 5);
    return {
      ...v,
      matrix: Array.from({ length: n }, () =>
        Array.from({ length: n }, () => randomInt(rand, 1, 20)).join(' '),
      ).join('; '),
    };
  },
  run: (v) => {
    const original = parseCostMatrix(v['matrix']);
    const maximise = v['goal'] === 'max';
    const n = original.length;
    const top = Math.max(...original.flat());
    const cost = maximise
      ? original.map((r) => r.map((x) => top - x))
      : original.map((r) => [...r]);
    const m = cost.map((r) => [...r]);
    const workers = Array.from({ length: n }, (_, i) => `W${i + 1}`);
    const jobs = Array.from({ length: n }, (_, i) => `J${i + 1}`);

    let rowLine: boolean[] = new Array<boolean>(n).fill(false);
    let colLine: boolean[] = new Array<boolean>(n).fill(false);
    let hot = new Set<string>();
    let hotState: VisualState = 'active';
    let assigned: number[] = [];
    let phase = 'start';

    const t = new SceneTracer(() => {
      const mark = (r: number, c: number): VisualState | undefined => {
        if (assigned[r] === c) return 'found';
        if (hot.has(`${r}:${c}`)) return hotState;
        if (rowLine[r] && colLine[c]) return 'frontier';
        if (rowLine[r] || colLine[c]) return 'visited';
        return m[r][c] === 0 ? undefined : 'muted';
      };
      const panels = [
        matrixPanel(
          'reduced matrix (0 = free choice)',
          m.map((r) => [...r]),
          mark,
          {
            rows: workers.map((w, r) => (rowLine[r] ? `${w} ━` : w)),
            cols: jobs.map((j, c) => (colLine[c] ? `${j} ┃` : j)),
          },
        ),
        matrixPanel(
          maximise ? 'profits (as entered)' : 'costs (as entered)',
          original.map((r) => [...r]),
          (r, c) => (assigned[r] === c ? 'found' : undefined),
          { rows: workers, cols: jobs },
        ),
      ];
      return {
        chips: [
          { label: 'size', value: `${n} × ${n}` },
          {
            label: 'lines',
            value: rowLine.filter(Boolean).length + colLine.filter(Boolean).length,
          },
          { label: 'phase', value: phase },
        ],
        panels: maximise
          ? [
              panels[0],
              panels[1],
              matrixPanel(
                'cost = largest profit − profit',
                cost.map((r) => [...r]),
                undefined,
                {
                  rows: workers,
                  cols: jobs,
                },
              ),
            ]
          : panels,
      };
    });

    t.snap(
      `Goal: give each of the ${n} workers exactly one of the ${n} jobs so that the total ${maximise ? 'profit is as high' : 'cost is as low'} as possible. Trying all ${n}! = ${factorial(n)} assignments gets slow fast; the Hungarian algorithm instead subtracts numbers from whole rows and columns – which shifts every assignment by the same amount – until a full assignment of zeros appears.${maximise ? ` To maximise, it first turns every profit p into a cost ${top} − p (${top} is the largest profit): the highest profit becomes the lowest cost.` : ''}`,
      -1,
      { n, assignments: factorial(n) },
    );

    phase = 'rows';
    for (let r = 0; r < n; r++) {
      const low = Math.min(...m[r]);
      const at = m[r].indexOf(low);
      hot = new Set([`${r}:${at}`]);
      hotState = 'active';
      const before = [...m[r]];
      for (let c = 0; c < n; c++) m[r][c] -= low;
      t.snap(
        `Row ${workers[r]}: its smallest value is ${low} (job ${jobs[at]}). ${low ? `Subtract ${low} from the whole row: ${before.join(', ')} → ${m[r].join(', ')}. Whatever job ${workers[r]} gets now costs ${low} less, for every assignment alike` : `It already has a 0, so nothing changes`}.`,
        0,
        { row: workers[r], min: low },
      );
    }
    phase = 'columns';
    for (let c = 0; c < n; c++) {
      const col = m.map((r) => r[c]);
      const low = Math.min(...col);
      const at = col.indexOf(low);
      hot = new Set([`${at}:${c}`]);
      for (let r = 0; r < n; r++) m[r][c] -= low;
      t.snap(
        `Column ${jobs[c]}: its smallest value is ${low}. ${low ? `Subtract ${low} from the whole column – every row now has a 0 and so does column ${jobs[c]}.` : 'There is a 0 already, so the column stays as it is.'}`,
        1,
        { column: jobs[c], min: low },
      );
    }

    let matchCol: number[] = [];
    for (let round = 1; round <= MAX_ROUNDS; round++) {
      hot = new Set();
      phase = `cover ${round}`;
      const cover = coverZeros(m);
      rowLine = cover.rows;
      colLine = cover.cols;
      matchCol = cover.matchCol;
      const lines = rowLine.filter(Boolean).length + colLine.filter(Boolean).length;
      const lineNames = [
        ...workers.filter((_, r) => rowLine[r]).map((w) => `row ${w}`),
        ...jobs.filter((_, c) => colLine[c]).map((j) => `column ${j}`),
      ];
      t.snap(
        `Cover every 0 with as few lines as possible: ${lineNames.join(', ')} – ${plural(lines, 'line')}. (The fewest lines equals the most zeros that can be picked in different rows and columns.)`,
        2,
        { lines, n },
      );
      if (lines === n) {
        t.snap(
          `${lines} lines = n = ${n}, so ${n} zeros can be picked, one in every row and every column. Done subtracting.`,
          3,
          { lines, n },
        );
        break;
      }
      let k = Infinity;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) if (!rowLine[r] && !colLine[c]) k = Math.min(k, m[r][c]);
      hot = new Set();
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
          if (!rowLine[r] && !colLine[c] && m[r][c] === k) hot.add(`${r}:${c}`);
      hotState = 'compare';
      t.snap(
        `Only ${lines} < ${n} lines: no full assignment of zeros yet. The smallest value not covered by any line is k = ${k}.`,
        4,
        { lines, k },
      );
      let crossed = 0;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          if (!rowLine[r] && !colLine[c]) m[r][c] -= k;
          else if (rowLine[r] && colLine[c]) {
            m[r][c] += k;
            crossed++;
          }
        }
      hot = new Set();
      t.snap(
        `Subtract k = ${k} from every uncovered value (at least one new 0 appears) and add ${k} to the ${plural(crossed, 'value')} where two lines cross. This equals subtracting ${k} from the uncovered rows and adding ${k} to the covered columns, so the best assignment is still the best; no value goes below 0.`,
        5,
        { k, crossed },
      );
    }

    rowLine = new Array<boolean>(n).fill(false);
    colLine = new Array<boolean>(n).fill(false);
    phase = 'assign';
    assigned = new Array<number>(n).fill(-1);
    matchCol.forEach((r, c) => r >= 0 && (assigned[r] = c));
    const total = original.reduce((s, row, r) => s + row[assigned[r]], 0);
    const pairs = workers.map((w, r) => `${w}→${jobs[assigned[r]]} (${original[r][assigned[r]]})`);
    t.snap(
      `Pick one 0 in every row and every column: ${pairs.join(', ')}. In the reduced matrix this assignment costs 0, and nothing can cost less than 0 – so in the original matrix it is the best one too.`,
      6,
      { assignment: pairs.join(' ') },
    );
    const best = maximise ? undefined : bruteForceAssignment(original);
    return t.finish(
      `${maximise ? 'Highest total profit' : 'Lowest total cost'}: ${original.map((row, r) => row[assigned[r]]).join(' + ')} = ${total}, found in O(n³) steps instead of checking all ${factorial(n)} assignments.${best !== undefined ? ` (Trying them all gives the same ${best}.)` : ''}`,
      6,
      { total, assignment: pairs.join(' ') },
    );
  },
};

function factorial(n: number): number {
  return n <= 1 ? 1 : n * factorial(n - 1);
}
