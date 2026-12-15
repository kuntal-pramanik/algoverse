import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

export interface Complex {
  readonly re: number;
  readonly im: number;
}
const num = (x: number): string => {
  const r = Math.round(x * 10) / 10;
  return String(Object.is(r, -0) ? 0 : r);
};
export const showComplex = ({ re, im }: Complex): string => {
  const i = num(im);
  if (i === '0') return num(re);
  const part = `${i.replace('-', '')}i`;
  if (num(re) === '0') return (im < 0 ? '−' : '') + part;
  return `${num(re)}${im < 0 ? '−' : '+'}${part}`;
};
const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
const mul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});

export const FFT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'fft',
  legend: [
    { state: 'compare', label: 'Pair going in' },
    { state: 'new', label: 'Pair coming out' },
    { state: 'visited', label: 'Finished in this stage' },
  ],
  fields: [
    {
      id: 'values',
      label: 'Samples (2, 4, 8 or 16)',
      kind: 'text',
      default: '1, 2, 3, 4, 4, 3, 2, 1',
    },
  ],
  examples: [
    { label: 'Constant', values: { values: '3, 3, 3, 3, 3, 3, 3, 3' } },
    { label: 'One wave', values: { values: '5, 4, 0, -4, -5, -4, 0, 4' } },
    { label: 'Fast wave', values: { values: '5, -5, 5, -5, 5, -5, 5, -5' } },
  ],
  code: () => [
    'reorder a by reversing the bits of each index',
    'for len ← 2, 4, 8 … n            ▸ one stage per size',
    '  for each block of length len, for k ← 0 to len/2 − 1',
    '    w ← e^(−2πi · k / len)       ▸ twiddle factor',
    '    u ← a[top]; v ← w · a[bottom]',
    '    a[top] ← u + v; a[bottom] ← u − v   ▸ butterfly',
    'a[f] = strength of the wave with f cycles',
  ],
  random: (rand) => ({
    values: Array.from({ length: 8 }, () => randomInt(rand, -5, 9)).join(', '),
  }),
  run: (v) => {
    const xs = parseInts(v['values'], {
      what: 'samples',
      minCount: 2,
      maxCount: 16,
      lo: -99,
      hi: 99,
    });
    const n = xs.length;
    const logN = Math.log2(n);
    if (!Number.isInteger(logN))
      throw new InputError(`The number of samples must be 2, 4, 8 or 16 (you entered ${n}).`);
    const stages: { label: string; values: Complex[]; marks: Record<number, VisualState> }[] = [];
    let magnitudes = false;
    const t = new SceneTracer(() => {
      const last = stages[stages.length - 1];
      return {
        chips: [{ label: 'butterflies', value: done }],
        panels: [
          cellsPanel('samples', xs),
          ...(stages.length
            ? [
                matrixPanel(
                  'values at each position, one column per stage',
                  xs.map((_, i) => stages.map((s) => showComplex(s.values[i]))),
                  (i, s) => stages[s].marks[i],
                  {
                    rows: xs.map((_, i) => `${i}`),
                    cols: stages.map((s) => s.label),
                    cellSize: 80,
                  },
                ),
              ]
            : []),
          ...(magnitudes
            ? [
                {
                  kind: 'bars' as const,
                  label: 'strength |X[f]| of each frequency f',
                  bars: last.values.map((z, id) => ({
                    id,
                    value: Math.round(Math.hypot(z.re, z.im) * 10) / 10,
                    state: 'found' as const,
                  })),
                },
              ]
            : []),
        ],
      };
    });
    let done = 0;
    t.snap(
      `Goal: turn ${n} samples into ${n} frequencies. Computing each frequency separately needs ${n}² = ${n * n} multiplications; the FFT splits the samples into even and odd positions again and again and reuses the halves.`,
      -1,
      { n },
    );
    const rev = (i: number) => {
      let r = 0;
      for (let b = 0; b < logN; b++) if (i & (1 << b)) r |= 1 << (logN - 1 - b);
      return r;
    };
    stages.push({
      label: 'reordered',
      values: xs.map((_, i) => ({ re: xs[rev(i)], im: 0 })),
      marks: {},
    });
    const demo = n > 2 ? 1 : 0;
    t.snap(
      `Reorder: index ${demo} = ${demo.toString(2).padStart(logN, '0')} in binary becomes ${rev(demo).toString(2).padStart(logN, '0')} = ${rev(demo)}. This is the order the repeated even/odd split ends in.`,
      0,
    );
    for (let len = 2; len <= n; len *= 2) {
      const prev = stages[stages.length - 1];
      const cur = {
        label: `after size ${len}`,
        values: [...prev.values],
        marks: {} as Record<number, VisualState>,
      };
      stages.push(cur);
      for (let start = 0; start < n; start += len)
        for (let k = 0; k < len / 2; k++) {
          const top = start + k;
          const bottom = top + len / 2;
          const angle = (-2 * Math.PI * k) / len;
          const w = { re: Math.cos(angle), im: Math.sin(angle) };
          const u = prev.values[top];
          const x = mul(w, prev.values[bottom]);
          cur.values[top] = add(u, x);
          cur.values[bottom] = sub(u, x);
          done++;
          prev.marks = { [top]: 'compare', [bottom]: 'compare' };
          cur.marks = { ...cur.marks, [top]: 'new', [bottom]: 'new' };
          t.snap(
            `Size ${len}, positions ${top} and ${bottom}: w = ${showComplex(w)}, v = w · ${showComplex(prev.values[bottom])} = ${showComplex(x)}. One product gives two results: ${showComplex(u)} + v = ${showComplex(cur.values[top])} and ${showComplex(u)} − v = ${showComplex(cur.values[bottom])}.`,
            5,
            { len, k, w: showComplex(w) },
          );
          cur.marks = { ...cur.marks, [top]: 'visited', [bottom]: 'visited' };
        }
      prev.marks = {};
    }
    stages[stages.length - 1].marks = {};
    magnitudes = true;
    const out = stages[stages.length - 1].values;
    return t.finish(
      `Done with ${plural(done, 'butterfly', 'butterflies')} instead of ${n * n} multiplications: n/2 · log₂ n. X[0] = ${showComplex(out[0])} is the plain sum of the samples.`,
      6,
      { result: out.map(showComplex).join(' '), butterflies: done },
    );
  },
};
