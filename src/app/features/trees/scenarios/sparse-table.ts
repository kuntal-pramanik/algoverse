import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel } from '../../../ui/scene-view/scene';

export const SPARSE_TABLE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'sparse-table',
  legend: [
    { state: 'compare', label: 'Two halves' },
    { state: 'new', label: 'Computed now' },
    { state: 'active', label: 'Query range' },
    { state: 'found', label: 'Blocks that answer the query' },
  ],
  fields: [
    { id: 'values', label: 'Array', kind: 'text', default: '7, 2, 3, 0, 5, 10, 3, 12' },
    { id: 'query', label: 'Minimum of range (l-r)', kind: 'text', default: '1-6' },
  ],
  code: () => [
    'm[0][i] ← a[i]',
    'for k ← 1 while 2^k ≤ n',
    '  for each i: m[k][i] ← min(m[k−1][i], m[k−1][i + 2^(k−1)])',
    'query(l, r): k ← ⌊log2(r − l + 1)⌋',
    '  return min(m[k][l], m[k][r − 2^k + 1])',
  ],
  random: (rand) => {
    const n = randomInt(rand, 7, 12);
    const l = randomInt(rand, 0, n - 3);
    return {
      values: Array.from({ length: n }, () => randomInt(rand, 0, 60)).join(', '),
      query: `${l}-${randomInt(rand, l + 1, n - 1)}`,
    };
  },
  run: (v) => {
    const a = parseInts(v['values'], { minCount: 2, maxCount: 16 });
    const n = a.length;
    const q = /^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$/.exec(v['query'] ?? '');
    if (!q) throw new InputError('Write the range as l-r, e.g. 1-6.');
    const [l, r] = [Number(q[1]), Number(q[2])];
    if (l > r || r >= n) throw new InputError(`Use a range inside 0-${n - 1}.`);
    const levels = Math.floor(Math.log2(n)) + 1;
    const m: (number | '')[][] = Array.from({ length: levels }, (_, k) =>
      a.map((x) => (k ? '' : x)),
    );
    let marks: Record<string, VisualState> = {};
    let arr: Record<number, VisualState> = {};
    const t = new SceneTracer(() => ({
      panels: [
        cellsPanel('array', a, arr),
        matrixPanel(
          'm[k][i] = minimum of the 2^k values starting at i',
          m.map((row) => [...row]),
          (k, i) => marks[`${k},${i}`] ?? (m[k][i] === '' ? 'muted' : undefined),
          { rows: m.map((_, k) => `${2 ** k}`), cols: a.map((_, i) => String(i)), cellSize: 38 },
        ),
      ],
    }));
    t.snap(
      'Goal: answer "what is the minimum of l…r?" instantly, for an array that never changes. Precompute the minimum of every block whose length is a power of two.',
      0,
      { n, levels },
    );
    for (let k = 1; k < levels; k++) {
      const half = 2 ** (k - 1);
      for (let i = 0; i + 2 * half <= n; i++) {
        const x = m[k - 1][i] as number;
        const y = m[k - 1][i + half] as number;
        m[k][i] = Math.min(x, y);
        marks = {
          [`${k - 1},${i}`]: 'compare',
          [`${k - 1},${i + half}`]: 'compare',
          [`${k},${i}`]: 'new',
        };
        t.snap(
          `Block of ${2 * half} from ${i}: two halves of ${half}, so min(${x}, ${y}) = ${m[k][i]}.`,
          2,
          { k, i, min: m[k][i] },
        );
      }
    }
    const len = r - l + 1;
    const k = Math.floor(Math.log2(len));
    const second = r - 2 ** k + 1;
    marks = {};
    arr = Object.fromEntries(Array.from({ length: len }, (_, i) => [l + i, 'active' as const]));
    t.snap(
      `Query ${l}–${r} has length ${len}. The largest power of two that fits is 2^${k} = ${2 ** k}.`,
      3,
      { l, r, k },
    );
    const x = m[k][l] as number;
    const y = m[k][second] as number;
    marks = { [`${k},${l}`]: 'found', [`${k},${second}`]: 'found' };
    const overlap = l + 2 ** k - second;
    return t.finish(
      `One block from the left end, one ending at the right end: min(${x}, ${y}) = ${Math.min(x, y)}. ${overlap > 0 && second !== l ? `They overlap in ${overlap} place${overlap === 1 ? '' : 's'}, which does not hurt a minimum. ` : ''}Every query is O(1).`,
      4,
      { result: Math.min(x, y) },
    );
  },
};
