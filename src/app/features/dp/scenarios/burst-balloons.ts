import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseInts } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel } from '../../../ui/scene-view/scene';

export const BURST_BALLOONS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'burst-balloons',
  legend: [
    { state: 'active', label: 'Range l…r' },
    { state: 'pivot', label: 'Burst last' },
    { state: 'compare', label: 'Smaller ranges used' },
    { state: 'muted', label: 'Wall (counts as 1)' },
    { state: 'found', label: 'Answer' },
  ],
  fields: [{ id: 'balloons', label: 'Balloon numbers', kind: 'text', default: '3, 1, 5, 8' }],
  examples: [{ label: 'Six balloons', values: { balloons: '2, 4, 3, 5, 1, 6' } }],
  code: () => [
    'put a 1 on both sides of the row',
    'for len ← 1 to n; for each range l … r of that length',
    '  for each k in l … r: burst k LAST in this range',
    '    coins ← best[l][k−1] + b[l−1]·b[k]·b[r+1] + best[k+1][r]',
    '  best[l][r] ← max of them',
    'answer ← best[1][n]',
    'unfold the choices to get the order',
  ],
  random: (rand) => ({
    balloons: Array.from({ length: randomInt(rand, 4, 6) }, () => randomInt(rand, 1, 9)).join(', '),
  }),
  run: (v) => {
    const row = parseInts(v['balloons'], { what: 'balloons', maxCount: 8, lo: 0, hi: 99 });
    const n = row.length;
    const b = [1, ...row, 1];
    const best: number[][] = Array.from({ length: n + 2 }, () => new Array<number>(n + 2).fill(0));
    const last: number[][] = best.map((r) => r.map(() => 0));
    const filled = new Set<string>();
    let marks: Record<string, VisualState> = {};
    let cells: Record<number, VisualState> = { 0: 'muted', [n + 1]: 'muted' };
    const t = new SceneTracer(() => ({
      panels: [
        cellsPanel('balloons', b, cells),
        matrixPanel(
          'best[l][r] – most coins from balloons l … r',
          row.map((_, l) =>
            row.map((__, r) => (filled.has(`${l + 1},${r + 1}`) ? best[l + 1][r + 1] : '')),
          ),
          (l, r) => marks[`${l + 1},${r + 1}`] ?? (l > r ? 'muted' : undefined),
          {
            rows: row.map((_, i) => `l=${i + 1}`),
            cols: row.map((_, i) => `r=${i + 1}`),
            cellSize: 50,
          },
        ),
      ],
    }));
    t.snap(
      'Goal: bursting a balloon pays left · own · right, then its neighbours move together. Choosing the first balloon makes the two sides depend on each other – so ask instead which balloon of a range bursts LAST: then both sides are independent.',
      0,
      { n },
    );
    for (let len = 1; len <= n; len++)
      for (let l = 1; l + len - 1 <= n; l++) {
        const r = l + len - 1;
        let top = -1;
        const parts: string[] = [];
        for (let k = l; k <= r; k++) {
          const own = b[l - 1] * b[k] * b[r + 1];
          const coins = best[l][k - 1] + own + best[k + 1][r];
          parts.push(
            `${b[k]}: ${best[l][k - 1]} + ${b[l - 1]}·${b[k]}·${b[r + 1]} + ${best[k + 1][r]} = ${coins}`,
          );
          if (coins > top) {
            top = coins;
            last[l][r] = k;
          }
        }
        best[l][r] = top;
        filled.add(`${l},${r}`);
        const k = last[l][r];
        cells = { 0: 'muted', [n + 1]: 'muted' };
        for (let i = l; i <= r; i++) cells[i] = i === k ? 'pivot' : 'active';
        marks = { [`${l},${r}`]: 'active' };
        if (k > l) marks[`${l},${k - 1}`] = 'compare';
        if (k < r) marks[`${k + 1},${r}`] = 'compare';
        t.snap(`Balloons ${l}–${r}, last one is ${parts.join('; ')}. Best: ${top}.`, 3, {
          l,
          r,
          last: b[k],
          best: top,
        });
      }
    const order: number[] = [];
    const unfold = (l: number, r: number): void => {
      if (l > r) return;
      const k = last[l][r];
      unfold(l, k - 1);
      unfold(k + 1, r);
      order.push(b[k]);
    };
    unfold(1, n);
    cells = { 0: 'muted', [n + 1]: 'muted' };
    marks = { [`1,${n}`]: 'found' };
    return t.finish(
      `The most coins are ${best[1][n]}, bursting in the order ${order.join(', ')}. O(n³) time instead of n! orders.`,
      6,
      { answer: best[1][n], order: order.join(' ') },
    );
  },
};
