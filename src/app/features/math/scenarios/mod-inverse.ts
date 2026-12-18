import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel } from '../../../ui/scene-view/scene';

export const MOD_INVERSE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'mod-inverse',
  legend: [
    { state: 'compare', label: 'Rows used' },
    { state: 'new', label: 'New row' },
    { state: 'found', label: 'Answer' },
    { state: 'removed', label: 'No inverse' },
  ],
  fields: [
    { id: 'a', label: 'a', kind: 'number', default: '17', min: 1, max: 99999 },
    { id: 'm', label: 'Modulus m', kind: 'number', default: '43', min: 2, max: 99999 },
  ],
  examples: [{ label: 'No inverse', values: { a: '6', m: '15' } }],
  code: () => [
    '(r0, s0) ← (m, 0); (r1, s1) ← (a mod m, 1)',
    'while r1 ≠ 0',
    '  q ← ⌊r0 / r1⌋',
    '  r2 ← r0 − q · r1; s2 ← s0 − q · s1   ▸ r ≡ a · s (mod m)',
    '  shift both rows down by one',
    'if gcd = r0 ≠ 1: no inverse',
    'return s0 mod m',
  ],
  random: (rand) => {
    const m = randomInt(rand, 20, 400);
    return { a: String(randomInt(rand, 2, m - 1)), m: String(m) };
  },
  run: (v) => {
    const a = parseOneInt(v['a'], 'a', 1, 99999);
    const m = parseOneInt(v['m'], 'm', 2, 99999);
    const rows: (string | number)[][] = [];
    let mark: (r: number, c: number) => VisualState | undefined = () => undefined;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'a', value: a },
        { label: 'm', value: m },
      ],
      panels: [
        matrixPanel(
          'extended Euclid – in every row: r ≡ a · s (mod m)',
          rows.map((r) => [...r]),
          mark,
          { cols: ['q', 'r', 's', 'a · s mod m'], cellSize: 92 },
        ),
      ],
    }));
    const mod = (x: number) => ((x % m) + m) % m;
    const row = (q: number | '', r: number, s: number) =>
      rows.push([q, r, s, mod((a % m) * mod(s))]);
    row('', m, 0);
    row('', a % m, 1);
    t.snap(
      `Goal: find x with ${a} · x ≡ 1 (mod ${m}) – the number that "undoes" multiplying by ${a}. Run the Euclidean algorithm for gcd(${a}, ${m}) and also track how each remainder is built from ${a}.`,
      0,
      { a, m },
    );
    let [r0, s0, r1, s1] = [m, 0, a % m, 1];
    while (r1 !== 0) {
      const q = Math.floor(r0 / r1);
      const r2 = r0 - q * r1;
      const s2 = s0 - q * s1;
      row(q, r2, s2);
      const last = rows.length - 1;
      mark = (r) => (r === last ? 'new' : r >= last - 2 ? 'compare' : undefined);
      t.snap(
        `q = ⌊${r0} / ${r1}⌋ = ${q}. Subtract q times the lower row from the upper one: r = ${r0} − ${q} · ${r1} = ${r2} and s = ${s0} − ${q} · (${s1}) = ${s2}.`,
        3,
        { q, r: r2, s: s2 },
      );
      [r0, s0, r1, s1] = [r1, s1, r2, s2];
    }
    const answer = rows.length - 2;
    if (r0 !== 1) {
      mark = (r) => (r === answer ? 'removed' : undefined);
      return t.finish(
        `The last non-zero remainder is gcd(${a}, ${m}) = ${r0}, not 1. Every multiple of ${a} shares the factor ${r0} with ${m}, so ${a} · x can never leave remainder 1: there is no inverse.`,
        5,
        { gcd: r0, inverse: 'none' },
      );
    }
    const x = mod(s0);
    mark = (r) => (r === answer ? 'found' : undefined);
    return t.finish(
      `gcd = 1, and that row says 1 ≡ ${a} · (${s0}). So the inverse is ${s0} mod ${m} = ${x}. Check: ${a} · ${x} = ${a * x} = ${Math.floor((a * x) / m)} · ${m} + 1.`,
      6,
      { gcd: 1, inverse: x },
    );
  },
};
