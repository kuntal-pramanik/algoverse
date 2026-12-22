import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { BarsPanel, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { bitsOf, sketchHash } from './sketch-hash';

const MAX_ITEMS = 30;
const MAX_EXTRA = 5000;

/**
 * Bias constant α_m = 1 / (m ∫₀^∞ log₂((2 + u) / (1 + u))^m du) from the HyperLogLog paper; it
 * tabulates 16, 32 and 64, and the same integral gives the values for 4 and 8.
 */
export const ALPHA: Readonly<Record<number, number>> = {
  4: 0.532,
  8: 0.626,
  16: 0.673,
  32: 0.697,
  64: 0.709,
};

const CODE = [
  'm = 2^b registers, all 0',
  'add(x): h = hash(x), 32 bits',
  '  j = the first b bits of h (which register)',
  '  ρ = position of the first 1 in the other 32 − b bits',
  '  M[j] = max(M[j], ρ)',
  'estimate: Z = Σ 2^(−M[j]),  E = α_m · m² / Z',
  '  E ≤ 2.5·m and V registers still 0 → E = m · ln(m / V) (linear counting)',
  'expected error ≈ 1.04 / √m',
];

export interface HllResult {
  readonly registers: readonly number[];
  readonly estimate: number;
  readonly raw: number;
  readonly truth: number;
}

/** Registers and estimate for a list of items (used by the run and its spec). */
export function hyperLogLog(items: readonly string[], b: number): HllResult {
  const m = 2 ** b;
  const M = new Array<number>(m).fill(0);
  for (const x of items) {
    const { j, rho } = place(sketchHash(x), b);
    M[j] = Math.max(M[j], rho);
  }
  const { raw, estimate } = estimateOf(M);
  return { registers: M, raw, estimate, truth: new Set(items).size };
}

function place(h: number, b: number): { j: number; rho: number } {
  const j = h >>> (32 - b);
  const rest = (h << b) >>> 0; // the other 32 − b bits, moved to the top
  const rho = rest === 0 ? 32 - b + 1 : Math.clz32(rest) + 1;
  return { j, rho };
}

function estimateOf(M: readonly number[]): {
  z: number;
  raw: number;
  zeros: number;
  estimate: number;
  small: boolean;
} {
  const m = M.length;
  const z = M.reduce((s, r) => s + 2 ** -r, 0);
  const raw = (ALPHA[m] * m * m) / z;
  const zeros = M.filter((r) => r === 0).length;
  const small = raw <= 2.5 * m && zeros > 0;
  return { z, raw, zeros, small, estimate: small ? m * Math.log(m / zeros) : raw };
}

const fmt = (x: number, d = 2): string => String(Math.round(x * 10 ** d) / 10 ** d);

export const HYPERLOGLOG: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'hyperloglog',
  legend: [
    { state: 'pivot', label: 'Bucket bits (which register)' },
    { state: 'compare', label: 'Leading zeros' },
    { state: 'found', label: 'First 1 (its position = ρ)' },
    { state: 'active', label: 'Register being updated' },
    { state: 'sorted', label: 'Register raised' },
    { state: 'muted', label: 'Bits not used' },
  ],
  fields: [
    {
      id: 'b',
      label: 'Bucket bits b (m = 2^b registers)',
      kind: 'number',
      default: '4',
      min: 2,
      max: 6,
    },
    {
      id: 'items',
      label: 'Visitors (names, repeats allowed)',
      kind: 'text',
      default: 'ann bob cat dan ann eve bob fay gus ann hal ivy',
    },
    {
      id: 'extra',
      label: 'Then add this many new visitors',
      kind: 'number',
      default: '300',
      min: 0,
      max: MAX_EXTRA,
    },
    {
      id: 'seed',
      label: 'Seed for the extra visitors',
      kind: 'number',
      default: '1',
      min: 1,
      max: 999,
    },
  ],
  examples: [
    { label: '64 registers, 5000 visitors', values: { b: '6', extra: '5000', seed: '7' } },
    { label: 'Tiny: 4 registers', values: { b: '2', items: 'a b c d e f a b', extra: '0' } },
  ],
  help: 'Each visitor name is hashed to 32 bits. The first b bits pick a register; the rest give ρ, the position of the first 1. The extra visitors are generated (all different) and added in one go.',
  code: () => CODE,
  random: (rand, v) => ({
    ...v,
    b: String(randomInt(rand, 2, 6)),
    items: Array.from(
      { length: randomInt(rand, 4, 14) },
      () =>
        ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal', 'ivy', 'jo'][
          randomInt(rand, 0, 9)
        ],
    ).join(' '),
    extra: String([0, 50, 300, 1000, 5000][randomInt(rand, 0, 4)]),
    seed: String(randomInt(rand, 1, 999)),
  }),
  run: (v) => {
    const b = parseOneInt(v['b'], 'the bucket bits b', 2, 6);
    const text = parseText(v['items'], 'visitors', 400);
    const items = text.split(/[\s,;]+/).filter(Boolean);
    if (items.length > MAX_ITEMS)
      throw new InputError(
        `Please type at most ${MAX_ITEMS} visitors; use "add this many" for more.`,
      );
    for (const x of items)
      if (!/^[a-z0-9_-]{1,12}$/i.test(x))
        throw new InputError(`"${x}" is not a visitor name: use up to 12 letters, digits, - or _.`);
    const extra = parseOneInt(v['extra'], 'the number of extra visitors', 0, MAX_EXTRA);
    const seed = parseOneInt(v['seed'], 'the seed', 1, 999);
    const m = 2 ** b;
    const M = new Array<number>(m).fill(0);
    const seen = new Set<string>();
    let bits: number[] = new Array<number>(32).fill(0);
    let bitMarks: Record<number, VisualState> = {};
    let pointers: CellPointer[] = [];
    let focus = -1;
    let raised = false;
    let showBits = true;
    let itemsSeen = 0;

    const t = new SceneTracer(() => {
      const regs: BarsPanel = {
        kind: 'bars',
        label: `registers M[0…${m - 1}] (largest ρ seen in each bucket)`,
        bars: M.map((r, j) => ({
          id: j,
          value: r,
          caption: String(j),
          state: j === focus ? (raised ? 'sorted' : 'active') : r === 0 ? 'muted' : undefined,
        })),
        max: Math.max(6, ...M),
        height: 150,
      };
      return {
        chips: [
          { label: 'm', value: m },
          { label: 'visits (with repeats)', value: itemsSeen },
          { label: 'truly distinct', value: seen.size },
          { label: 'memory', value: `${m} × 6 bits` },
        ],
        panels: [
          ...(showBits
            ? [
                {
                  ...cellsPanel(
                    'hash in bits',
                    bits,
                    bitMarks,
                    pointers,
                    bits.map((_, i) => (i === 0 || i === b || i === 31 ? String(i + 1) : '')),
                  ),
                  size: 22,
                },
              ]
            : []),
          regs,
        ],
      };
    });

    t.snap(
      `Goal: count how many different visitors there are without remembering them. Hash each visitor to 32 random-looking bits. A hash that starts with k zeros is rare (chance 1 in 2^k), so the longest run of leading zeros seen hints at how many different hashes there were. HyperLogLog splits the visitors into m = 2^${b} = ${m} buckets and averages, which makes the guess steady. Repeats give the same hash, so they change nothing.`,
      0,
      { b, m },
    );
    items.forEach((x) => {
      const h = sketchHash(x);
      const { j, rho } = place(h, b);
      bits = bitsOf(h);
      bitMarks = Object.fromEntries(
        bits.map((_, i): [number, VisualState] => [
          i,
          i < b ? 'pivot' : i < b + rho - 1 ? 'compare' : i === b + rho - 1 ? 'found' : 'muted',
        ]),
      );
      pointers = [
        { index: 0, label: `bucket ${j}`, tone: 'pivot', above: true },
        ...(b + rho - 1 < 32
          ? [{ index: b + rho - 1, label: `ρ = ${rho}`, tone: 'found' as const }]
          : []),
      ];
      focus = j;
      const old = M[j];
      const repeat = seen.has(x);
      seen.add(x);
      itemsSeen++;
      raised = rho > old;
      M[j] = Math.max(old, rho);
      t.snap(
        `"${x}" hashes to ${bits.slice(0, b).join('')} | ${bits.slice(b).join('')}. The first ${b} bits ${bits.slice(0, b).join('')} = bucket ${j}. In the rest, the first 1 is at position ρ = ${rho} (${plural(rho - 1, 'leading zero')}). M[${j}] = max(${old}, ${rho}) = ${M[j]}${repeat ? ` – "${x}" was here before, and the same hash cannot raise anything` : raised ? ' – raised' : ' – unchanged'}.`,
        raised ? 4 : 3,
        { item: x, bucket: j, rho, [`M[${j}]`]: M[j] },
      );
    });
    raised = false;
    if (extra > 0) {
      for (let i = 0; i < extra; i++) {
        const id = `#${seed}-${i}`;
        const { j, rho } = place(sketchHash(id), b);
        M[j] = Math.max(M[j], rho);
        seen.add(id);
        itemsSeen++;
      }
      focus = -1;
      showBits = false;
      t.snap(
        `${extra} more visitors arrive, all different, each handled the same way (hash, bucket, ρ, max). The registers now hold the largest ρ per bucket; the highest is ${Math.max(...M)}. Still only ${m} small numbers in memory.`,
        4,
        { added: extra, highest: Math.max(...M) },
      );
    }
    focus = -1;
    showBits = false;
    const e = estimateOf(M);
    const groups = [...new Set(M)]
      .sort((a, c) => a - c)
      .map((r) => [r, M.filter((x) => x === r).length] as const);
    t.snap(
      `Estimate. Z = Σ 2^(−M[j]) over all ${m} registers: ${groups.map(([r, c]) => `${c} × 2^−${r}`).join(' + ')} = ${fmt(e.z, 4)}. Raw estimate E = α_m · m² / Z = ${ALPHA[m]} × ${m}² / ${fmt(e.z, 4)} = ${fmt(e.raw, 1)}. (α_${m} = ${ALPHA[m]} corrects a known bias of the harmonic mean.)`,
      5,
      { Z: fmt(e.z, 4), alpha: ALPHA[m], raw: fmt(e.raw, 1) },
    );
    t.snap(
      e.small
        ? `E = ${fmt(e.raw, 1)} ≤ 2.5 × ${m} = ${2.5 * m}, and ${plural(e.zeros, 'register is', 'registers are')} still 0. For small counts the empty registers tell more: linear counting gives E = m · ln(m / V) = ${m} × ln(${m} / ${e.zeros}) = ${fmt(e.estimate, 1)}.`
        : e.raw <= 2.5 * m
          ? `E = ${fmt(e.raw, 1)} ≤ 2.5 × ${m} = ${2.5 * m}, but no register is 0, so linear counting cannot be used: keep E = ${fmt(e.raw, 1)}.`
          : `E = ${fmt(e.raw, 1)} > 2.5 × ${m} = ${2.5 * m}, so the raw estimate is used as it is (the large-range correction only matters near 2^32 / 30 ≈ 143 million).`,
      6,
      { V: e.zeros, estimate: fmt(e.estimate, 1) },
    );
    const truth = seen.size;
    const err = truth ? Math.abs(e.estimate - truth) / truth : 0;
    const expected = 1.04 / Math.sqrt(m);
    return t.finish(
      `HyperLogLog says ≈ ${Math.round(e.estimate)} different visitors; the true number is ${truth} (${itemsSeen} visits with repeats). Error ${fmt(err * 100, 1)} %; the typical error for m = ${m} is 1.04 / √${m} = ${fmt(expected * 100, 1)} %. ${err <= expected ? 'This run is within it.' : 'This run is outside it – one standard error is not a guarantee; more registers shrink it.'} Memory: ${m} registers instead of ${truth} names.`,
      7,
      {
        estimate: Math.round(e.estimate),
        truth,
        error: `${fmt(err * 100, 1)} %`,
        expected: `${fmt(expected * 100, 1)} %`,
      },
    );
  },
};
