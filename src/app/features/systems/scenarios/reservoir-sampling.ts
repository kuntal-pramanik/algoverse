import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt, parseText } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { BarsPanel, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';

const MAX_ITEMS = 30;
const TRIALS = 1000;

const CODE = [
  'for i = 1, 2, 3 … (one item at a time; the length n is never known in advance):',
  '  if i ≤ k: put item i into the free slot i',
  '  else: j ← a random whole number from 1 to i',
  '    if j ≤ k: item i replaces slot j  (chance k / i)',
  '    else: item i is dropped  (chance 1 − k / i)',
  'after item i, every item seen so far is in the reservoir with chance k / i',
];

/** Indexes (0-based) kept by algorithm R; `rand` supplies the random numbers. */
export function reservoir(n: number, k: number, rand: () => number): number[] {
  const slots: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i < k) slots.push(i);
    else {
      const j = Math.floor(rand() * (i + 1));
      if (j < k) slots[j] = i;
    }
  }
  return slots;
}

/** How often each item ended in the sample over many runs. */
export function fairness(n: number, k: number, trials: number, seed: number): number[] {
  const rand = seededRandom(seed * 7 + 1);
  const counts = new Array<number>(n).fill(0);
  for (let t = 0; t < trials; t++) for (const i of reservoir(n, k, rand)) counts[i]++;
  return counts;
}

function parseStream(text: string | undefined): string[] {
  const items = parseText(text, 'stream', 300)
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (items.length < 2) throw new InputError('The stream needs at least 2 items, e.g. a b c d e.');
  if (items.length > MAX_ITEMS)
    throw new InputError(`Please use at most ${MAX_ITEMS} items so every step stays readable.`);
  for (const it of items)
    if (!/^[a-z0-9]{1,6}$/i.test(it))
      throw new InputError(
        `"${it}" is not an item: use short words or numbers (letters and digits, up to 6).`,
      );
  return items;
}

const fraction = (k: number, i: number) => `${Math.min(k, i)}/${i}`;

export const RESERVOIR_SAMPLING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'reservoir-sampling',
  legend: [
    { state: 'active', label: 'Item arriving now' },
    { state: 'compare', label: 'Random slot j' },
    { state: 'new', label: 'Kept: entered the reservoir' },
    { state: 'removed', label: 'Replaced or dropped' },
    { state: 'muted', label: 'Passed by, not kept' },
    { state: 'sorted', label: 'In the sample' },
  ],
  fields: [
    {
      id: 'stream',
      label: 'Stream of items (in arrival order)',
      kind: 'text',
      default: 'ant bee cat dog emu fox gnu hen ibis jay kiwi lark',
    },
    { id: 'k', label: 'Sample size k', kind: 'number', default: '3', min: 1, max: 6 },
    { id: 'seed', label: 'Random seed', kind: 'number', default: '7', min: 1, max: 999 },
  ],
  examples: [
    { label: 'Keep just one item', values: { k: '1', seed: '3' } },
    {
      label: 'A long stream of numbers',
      values: {
        stream: Array.from({ length: 24 }, (_, i) => String(i + 1)).join(' '),
        k: '4',
        seed: '11',
      },
    },
  ],
  help: 'Items pass by once, and nobody knows how many will come. Keep k of them so that, at every moment, each item seen so far had the same chance to be kept. The last frame repeats the whole run 1000 times to show that the chances really are equal.',
  code: () => CODE,
  random: (rand, v) => {
    const words = ['ant', 'bee', 'cat', 'dog', 'emu', 'fox', 'gnu', 'hen', 'owl', 'yak', 'elk'];
    const n = randomInt(rand, 3, 20);
    return {
      ...v,
      stream: Array.from({ length: n }, (_, i) => `${words[i % words.length]}${i + 1}`).join(' '),
      k: String(randomInt(rand, 1, Math.min(6, n))),
      seed: String(randomInt(rand, 1, 999)),
    };
  },
  run: (v) => {
    const items = parseStream(v['stream']);
    const k = parseOneInt(v['k'], 'the sample size k', 1, 6);
    const seed = parseOneInt(v['seed'], 'the seed', 1, 999);
    const n = items.length;
    if (k > n)
      throw new InputError(
        `The sample size k = ${k} is larger than the stream (${n} items): there is nothing to choose.`,
      );
    const rand = seededRandom(seed);
    const slots: number[] = [];
    let streamMarks: Record<number, VisualState> = {};
    let slotMarks: Record<number, VisualState> = {};
    let seen = 0;
    let histogram: BarsPanel | null = null;

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'items seen i', value: seen },
        { label: 'sample size k', value: k },
        { label: 'chance to be kept now', value: seen ? fraction(k, seen) : '–' },
      ],
      panels: [
        cellsPanel(
          'stream (chance of being in the sample right now)',
          items,
          Object.fromEntries(
            items.map((_, i) => [
              i,
              streamMarks[i] ??
                (i >= seen ? 'default' : slots.includes(i) ? 'sorted' : ('muted' as VisualState)),
            ]),
          ),
          [],
          items.map((_, i) => (i < seen ? fraction(k, seen) : '')),
        ),
        cellsPanel(
          `reservoir (${k} ${k === 1 ? 'slot' : 'slots'})`,
          Array.from({ length: k }, (_, j) => (j < slots.length ? items[slots[j]] : '–')),
          slotMarks,
          [],
          Array.from({ length: k }, (_, j) => `slot ${j + 1}`),
        ),
        ...(histogram ? [histogram] : []),
      ],
    }));

    t.snap(
      `Goal: keep a fair random sample of k = ${k} from a stream whose length nobody knows in advance – think of picking ${k} random log lines out of billions, in one pass and with room for only ${k}. Algorithm R fills the ${k} ${k === 1 ? 'slot' : 'slots'} first, then lets item i in with chance k / i, throwing out a random old one. After every step, each item seen so far is in the sample with the same chance k / i.`,
      0,
      { k, n },
    );
    for (let i = 0; i < n; i++) {
      seen = i + 1;
      const num = i + 1;
      if (i < k) {
        slots.push(i);
        streamMarks = { [i]: 'new' };
        slotMarks = { [i]: 'new' };
        t.snap(
          `Item ${num} "${items[i]}": i = ${num} ≤ k = ${k}, so there is a free slot – put it in slot ${num}. So far every item is kept for sure (chance ${num}/${num}).`,
          1,
          { i: num },
        );
        continue;
      }
      const j = Math.floor(rand() * (i + 1));
      if (j < k) {
        const out = slots[j];
        streamMarks = { [i]: 'new', [out]: 'removed' };
        slotMarks = { [j]: 'compare' };
        t.snap(
          `Item ${num} "${items[i]}": draw j from 1 to ${num} → j = ${j + 1} ≤ k = ${k}. It gets in (that happens with chance ${k}/${num}) and replaces slot ${j + 1}, which held "${items[out]}".`,
          3,
          { i: num, j: j + 1, chance: `${k}/${num}` },
        );
        slots[j] = i;
        slotMarks = { [j]: 'new' };
        streamMarks = { [i]: 'new' };
        t.snap(
          `Why is this fair to the old items? An item already in the sample stays unless slot j is exactly its slot: chance 1 − 1/${num}. Its old chance ${k}/${num - 1} × ${num - 1}/${num} = ${k}/${num} – the same as the newcomer's.`,
          5,
          { i: num, chance: `${k}/${num}` },
        );
      } else {
        streamMarks = { [i]: 'removed' };
        slotMarks = {};
        t.snap(
          `Item ${num} "${items[i]}": draw j from 1 to ${num} → j = ${j + 1} > k = ${k}, so it is dropped (chance 1 − ${k}/${num} = ${num - k}/${num}). The reservoir does not change.`,
          4,
          { i: num, j: j + 1 },
        );
      }
    }
    streamMarks = {};
    slotMarks = Object.fromEntries(slots.map((_, j) => [j, 'sorted']));
    const sample = slots.map((i) => items[i]);
    t.snap(
      `The stream has ended after ${n} items. The sample is ${sample.map((s) => `"${s}"`).join(', ')}. Each of the ${n} items had exactly the same chance, ${k}/${n}, to end up here – even though we never knew n while choosing.`,
      5,
      { sample: sample.join(' ') },
    );
    const counts = fairness(n, k, TRIALS, seed);
    const expected = (TRIALS * k) / n;
    const lo = Math.min(...counts);
    const hi = Math.max(...counts);
    histogram = {
      kind: 'bars',
      label: `times in the sample over ${TRIALS} runs (expected ${expected.toFixed(0)})`,
      bars: counts.map((c, i) => ({
        id: i,
        value: c,
        caption: items[i],
        state: Math.abs(c - expected) <= expected * 0.15 ? 'sorted' : 'compare',
      })),
    };
    return t.finish(
      `Fairness check: the same stream sampled ${TRIALS} times. Every item should be kept about ${TRIALS} × ${k}/${n} = ${expected.toFixed(1)} times; the counts range from ${lo} to ${hi}, which is the normal wobble of chance. ${plural(n, 'item')} passed, memory held only ${k}, and each item cost O(1) work.`,
      5,
      { sample: sample.join(' '), expected: Number(expected.toFixed(1)), min: lo, max: hi },
    );
  },
};
