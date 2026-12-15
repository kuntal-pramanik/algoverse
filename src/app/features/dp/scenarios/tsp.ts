import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts } from '../../../shared/input/parse';
import { circleLayout } from '../../../shared/geometry/tree-layout';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, graphPanel, matrixPanel } from '../../../ui/scene-view/scene';

export function parseDistances(text: string | undefined): number[][] {
  const rows = (text ?? '')
    .split(/[;\n]+/)
    .filter((r) => r.trim())
    .map((r) => parseInts(r, { what: 'distances', maxCount: 5, lo: 0, hi: 99 }));
  const n = rows.length;
  if (n < 3 || n > 5) throw new InputError('Enter 3 to 5 rows, separated by ";".');
  if (rows.some((r) => r.length !== n))
    throw new InputError(`Every row needs ${n} distances, one per city.`);
  return rows;
}

export const TSP: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'tsp',
  legend: [
    { state: 'active', label: 'State being filled' },
    { state: 'compare', label: 'Candidate it came from' },
    { state: 'found', label: 'Best tour' },
    { state: 'muted', label: 'Impossible state' },
  ],
  fields: [
    {
      id: 'dist',
      label: 'Distance table (rows separated by ;)',
      kind: 'text',
      default: '0 10 15 20; 10 0 35 25; 15 35 0 30; 20 25 30 0',
    },
  ],
  examples: [
    {
      label: 'Five cities',
      values: { dist: '0 2 9 10 7; 2 0 6 4 3; 9 6 0 8 5; 10 4 8 0 6; 7 3 5 6 0' },
    },
  ],
  code: () => [
    'best[{A}][A] ← 0',
    'for each set S of cities containing A, small sets first',
    '  for each end city j in S, j ≠ A',
    '    best[S][j] ← min over i in S∖{j} of best[S∖{j}][i] + d(i, j)',
    'answer ← min over j of best[all][j] + d(j, A)',
    'follow the choices backwards to read the tour',
  ],
  random: (rand) => {
    const n = 4;
    const d = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) d[i][j] = d[j][i] = randomInt(rand, 2, 40);
    return { dist: d.map((r) => r.join(' ')).join('; ') };
  },
  run: (v) => {
    const d = parseDistances(v['dist']);
    const n = d.length;
    const city = (i: number) => String.fromCharCode(65 + i);
    const sets = Array.from({ length: 1 << (n - 1) }, (_, m) => (m << 1) | 1).sort(
      (a, b) => bits(a) - bits(b) || a - b,
    );
    const setName = (m: number) =>
      Array.from({ length: n }, (_, i) => (m & (1 << i) ? city(i) : '')).join('');
    const best = new Map<string, { cost: number; from: number }>();
    best.set('1,0', { cost: 0, from: -1 });
    let marks: Record<string, VisualState> = {};
    let tour: number[] = [];
    const at = circleLayout(n, 170, 120, 105);
    const t = new SceneTracer(() => {
      const inTour = (i: number, j: number) =>
        tour.some(
          (c, x) => x > 0 && ((tour[x - 1] === i && c === j) || (tour[x - 1] === j && c === i)),
        );
      return {
        panels: [
          graphPanel(
            'cities',
            at.map((p, i) => ({
              id: i,
              ...p,
              label: city(i),
              state: tour.length ? 'found' : 'default',
            })),
            at.flatMap((_, i) =>
              at.slice(0, i).map((__, j) => ({
                id: `${j}-${i}`,
                from: j,
                to: i,
                label: d[i][j] === d[j][i] ? String(d[i][j]) : `${d[j][i]}/${d[i][j]}`,
                state: inTour(i, j)
                  ? ('found' as const)
                  : tour.length
                    ? ('muted' as const)
                    : ('default' as const),
              })),
            ),
          ),
          matrixPanel(
            'best[S][j] – cheapest walk from A through S that ends in j',
            sets.map((m) => Array.from({ length: n }, (_, j) => best.get(`${m},${j}`)?.cost ?? '')),
            (r, j) =>
              marks[`${sets[r]},${j}`] ??
              (!(sets[r] & (1 << j)) || (j === 0 && sets[r] !== 1) ? 'muted' : undefined),
            { rows: sets.map(setName), cols: at.map((_, i) => city(i)) },
          ),
        ],
      };
    });
    t.snap(
      `Goal: visit all ${n} cities once and return to A as cheaply as possible. Trying all orders is factorial; but for a set of visited cities only the cheapest way to each end city matters, not the order inside.`,
      0,
      { cities: n },
    );
    for (const m of sets.slice(1)) {
      for (let j = 1; j < n; j++) {
        if (!(m & (1 << j))) continue;
        const prev = m & ~(1 << j);
        let cost = Infinity;
        let from = -1;
        const parts: string[] = [];
        marks = { [`${m},${j}`]: 'active' };
        for (let i = 0; i < n; i++) {
          const b = best.get(`${prev},${i}`);
          if (!b) continue;
          marks[`${prev},${i}`] = 'compare';
          parts.push(`via ${city(i)}: ${b.cost} + ${d[i][j]} = ${b.cost + d[i][j]}`);
          if (b.cost + d[i][j] < cost) {
            cost = b.cost + d[i][j];
            from = i;
          }
        }
        best.set(`${m},${j}`, { cost, from });
        t.snap(
          `Visited {${setName(m)}}, ending in ${city(j)}: ${parts.join('; ')}. Keep the cheapest, ${cost}.`,
          3,
          { S: setName(m), j: city(j), best: cost },
        );
      }
    }
    const full = (1 << n) - 1;
    let total = Infinity;
    let end = 1;
    marks = {};
    const parts: string[] = [];
    for (let j = 1; j < n; j++) {
      const c = best.get(`${full},${j}`)!.cost + d[j][0];
      marks[`${full},${j}`] = 'compare';
      parts.push(`${city(j)}: ${c - d[j][0]} + ${d[j][0]} = ${c}`);
      if (c < total) {
        total = c;
        end = j;
      }
    }
    marks[`${full},${end}`] = 'found';
    t.snap(
      `All cities are visited; add the way home to A. ${parts.join('; ')}. The minimum is ${total}.`,
      4,
      {
        best: total,
      },
    );
    marks = {};
    const path: number[] = [0];
    for (let m = full, j = end; j > 0;) {
      marks[`${m},${j}`] = 'found';
      path.unshift(j);
      const { from } = best.get(`${m},${j}`)!;
      m &= ~(1 << j);
      j = from;
    }
    tour = [0, ...path];
    return t.finish(
      `Best tour: ${tour.map(city).join(' → ')} with length ${total}. The table has about n · 2ⁿ states – still exponential, but far less than (n − 1)! orders.`,
      5,
      { tour: tour.map(city).join(''), cost: total },
    );
  },
};

function bits(m: number): number {
  let c = 0;
  for (; m; m &= m - 1) c++;
  return c;
}
