import { SandboxScenario, endedEarly } from '../../../layout/sandbox-page/sandbox';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { DP_PRACTICE } from './dp-practice';
import { TABLE_TASKS, tableProblem } from './tables';

const names = (v: Readonly<Record<string, string>>) => Object.keys(tableProblem(v).params);
const SIGNATURE: Readonly<Record<string, string>> = {
  stairs: 'n',
  grid: 'grid',
  lcs: 'a, b',
  edit: 'a, b',
};

export const DP_SANDBOX: SandboxScenario = {
  kind: 'sandbox',
  topicId: 'dp-sandbox',
  legend: [
    { state: 'compare', label: 'get(row, col)' },
    { state: 'active', label: 'set(row, col, value)' },
    { state: 'visited', label: 'Filled' },
    { state: 'found', label: 'Right answer' },
    { state: 'removed', label: 'Wrong or empty' },
  ],
  fields: [
    { id: 'task', label: 'Problem', kind: 'choice', default: 'stairs', options: TABLE_TASKS },
    ...DP_PRACTICE.fields.filter((f) => f.id !== 'task'),
  ],
  tools: [
    {
      call: 'get(row, col)',
      text: 'reads a cell you have filled before; an empty one is an error.',
    },
    {
      call: 'set(row, col, value)',
      text: 'fills a cell. The last cell (bottom right) is the answer.',
    },
    {
      call: 'n · a, b · grid',
      text: 'the input: number of steps, two words, or the rows of costs.',
    },
  ],
  signature: (v) => `function fill(${SIGNATURE[v['task']]}, get, set) {`,
  starters: [
    {
      id: 'stairs',
      label: 'Climbing stairs',
      values: { task: 'stairs' },
      code: `// One row: set(0, i, ways to climb i steps).
set(0, 0, 1);
set(0, 1, 1);
for (let i = 2; i <= n; i++) {
  set(0, i, get(0, i - 1) + get(0, i - 2));
}`,
    },
    {
      id: 'lcs',
      label: 'Common subsequence',
      values: { task: 'lcs' },
      code: `// Row r: the first r letters of a. Column c: the first c letters of b.
for (let r = 0; r <= a.length; r++) {
  for (let c = 0; c <= b.length; c++) {
    if (r === 0 || c === 0) set(r, c, 0);
    else if (a[r - 1] === b[c - 1]) set(r, c, get(r - 1, c - 1) + 1);
    else set(r, c, Math.max(get(r - 1, c), get(r, c - 1)));
  }
}`,
    },
    {
      id: 'edit',
      label: 'Edit distance – finish it',
      values: { task: 'edit' },
      code: `// Turn a into b. The borders are done – complete the last line.
for (let r = 0; r <= a.length; r++) {
  for (let c = 0; c <= b.length; c++) {
    if (r === 0) set(r, c, c);
    else if (c === 0) set(r, c, r);
    else if (a[r - 1] === b[c - 1]) set(r, c, get(r - 1, c - 1));
    else set(r, c, 1 + get(r - 1, c - 1)); // also look above and to the left!
  }
}`,
    },
    {
      id: 'grid',
      label: 'Cheapest path',
      values: { task: 'grid' },
      code: `// Cheapest way to each cell, moving only right or down.
for (let r = 0; r < grid.length; r++) {
  for (let c = 0; c < grid[0].length; c++) {
    let before = 0;
    if (r && c) before = Math.min(get(r - 1, c), get(r, c - 1));
    else if (r) before = get(r - 1, c);
    else if (c) before = get(r, c - 1);
    set(r, c, grid[r][c] + before);
  }
}`,
    },
  ],
  random: (rand, v) => ({ ...DP_PRACTICE.random(rand, v), n: String(randomInt(rand, 6, 14)) }),
  prepare: (v) => {
    const p = tableProblem(v);
    return {
      tool: 'table',
      params: [...names(v), 'get', 'set'],
      values: p.params,
      rows: p.table.length,
      cols: p.cols.length,
    };
  },
  frames: (v, result) => {
    const p = tableProblem(v);
    const [R, C] = [p.table.length, p.cols.length];
    const cells = new Map<string, number>();
    let reads: string[] = [];
    let write = '';
    let verdict: Record<string, VisualState> = {};
    const t = new SceneTracer(() => ({
      panels: [
        matrixPanel(
          'your table',
          p.table.map((row, r) => row.map((_, c) => cells.get(`${r},${c}`) ?? '')),
          (r, c) => {
            const k = `${r},${c}`;
            return (
              verdict[k] ??
              (k === write
                ? 'active'
                : reads.includes(k)
                  ? 'compare'
                  : cells.has(k)
                    ? 'visited'
                    : undefined)
            );
          },
          { rows: p.rows, cols: p.cols },
        ),
      ],
    }));
    t.snap(`Goal: ${p.goal} Fill the table so that its last cell holds the answer.`);
    for (const op of result.ops) {
      const k = `${op.args[0]},${op.args[1]}`;
      if (op.name === 'get') {
        reads.push(k);
        continue; // shown together with the cell they lead to
      }
      write = k;
      cells.set(k, op.result as number);
      const used = reads.map((x) => `(${x.replace(',', ', ')}) = ${cells.get(x)}`);
      t.snap(
        `set(${op.args[0]}, ${op.args[1]}, ${op.result})${used.length ? `, after reading ${used.join(' and ')}` : ''}.`,
        -1,
        { row: op.args[0], column: op.args[1], value: op.result },
      );
      reads = [];
    }
    write = '';
    reads = [];
    const early = endedEarly(t, result);
    if (early) return early;
    const end = `${R - 1},${C - 1}`;
    const want = p.table[R - 1][C - 1];
    if (cells.get(end) === want) {
      verdict = { [end]: 'found' };
      return t.finish(
        `Correct! The last cell is ${want}. ${plural(cells.size, 'cell')} filled.`,
        -1,
        {
          answer: want,
          ok: true,
        },
      );
    }
    // the first cell that is wrong usually shows the mistake
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        const got = cells.get(`${r},${c}`);
        if (got === p.table[r][c]) continue;
        verdict = { [`${r},${c}`]: 'removed' };
        return t.finish(
          `Not yet. Cell (${r}, ${c}) ${got === undefined ? 'was never filled' : `is ${got}`}, but should be ${p.table[r][c]}. ${p.rule}`,
          -1,
          { row: r, column: c, expected: p.table[r][c], ok: false },
        );
      }
    return t.finish('Something is missing in the table.', -1, { ok: false });
  },
};
