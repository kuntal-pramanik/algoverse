import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

const DAY_TONES: readonly VisualState[] = ['active', 'frontier', 'path', 'visited', 'compare'];

/** Day number of every package when each day carries at most `cap`. */
export function loadDays(weights: readonly number[], cap: number): number[] {
  let day = 1;
  let load = 0;
  return weights.map((w) => {
    if (load + w > cap) {
      day++;
      load = 0;
    }
    load += w;
    return day;
  });
}

export const BINARY_SEARCH_ANSWER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'binary-search-answer',
  legend: [
    { state: 'active', label: 'Loaded on the same day' },
    { state: 'found', label: 'Capacity works' },
    { state: 'removed', label: 'Capacity too small' },
  ],
  fields: [
    {
      id: 'weights',
      label: 'Package weights (in order)',
      kind: 'text',
      default: '3, 2, 2, 4, 1, 4',
    },
    { id: 'days', label: 'Days allowed', kind: 'number', default: '3', min: 1, max: 14 },
  ],
  examples: [
    { label: 'Ten packages', values: { weights: '1, 2, 3, 4, 5, 6, 7, 8, 9, 10', days: '5' } },
  ],
  help: 'Packages are loaded in the given order. Find the smallest ship capacity that delivers all of them in time.',
  code: () => [
    'lo ← max(weights)    ▸ must fit the heaviest package',
    'hi ← sum(weights)    ▸ everything in one day',
    'while lo < hi',
    '  mid ← ⌊(lo + hi) / 2⌋',
    '  if daysNeeded(mid) ≤ D: hi ← mid   ▸ works, try smaller',
    '  else: lo ← mid + 1                ▸ too small',
    'return lo',
  ],
  random: (rand) => {
    const n = randomInt(rand, 5, 10);
    return {
      weights: Array.from({ length: n }, () => randomInt(rand, 1, 12)).join(', '),
      days: String(randomInt(rand, 2, n - 1)),
    };
  },
  run: (v) => {
    const w = parseInts(v['weights'], { what: 'weights', maxCount: 14, lo: 1, hi: 99 });
    const days = parseOneInt(v['days'], 'days', 1, 14);
    if (days > w.length)
      throw new InputError(`${w.length} packages never need more than ${w.length} days.`);
    let lo = Math.max(...w);
    let hi = w.reduce((a, b) => a + b, 0);
    let plan: number[] | null = null;
    let done = false;
    const tried: [number, number, string][] = [];
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'capacity range', value: done ? lo : `${lo} … ${hi}` },
        { label: 'days allowed', value: days },
      ],
      panels: [
        cellsPanel(
          'packages',
          w,
          Object.fromEntries(
            w.map((_, i) => [i, plan ? DAY_TONES[(plan[i] - 1) % DAY_TONES.length] : undefined]),
          ),
          [],
          w.map((_, i) => (plan ? `day ${plan[i]}` : '–')),
        ),
        ...(tried.length
          ? [
              matrixPanel(
                'capacities tried',
                tried,
                (r, c) => (c < 2 ? undefined : tried[r][1] <= days ? 'found' : 'removed'),
                { cols: ['capacity', 'days', 'enough?'], cellSize: 72 },
              ),
            ]
          : []),
      ],
    }));
    t.snap(
      `Goal: the smallest ship capacity that carries every package within ${plural(days, 'day')}. If a capacity works, every bigger one works too – so instead of searching an array, binary-search the answer itself.`,
      -1,
      { packages: w.length, days },
    );
    t.snap(
      `The answer is at least ${lo} (the heaviest package must fit) and at most ${hi} (everything in one day).`,
      1,
      { lo, hi },
    );
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      plan = null;
      t.snap(`Try the middle: mid = ⌊(${lo} + ${hi}) / 2⌋ = ${mid}.`, 3, { lo, hi, mid });
      plan = loadDays(w, mid);
      const need = plan[plan.length - 1];
      const ok = need <= days;
      tried.push([mid, need, ok ? 'yes' : 'no']);
      const before = `${lo} … ${hi}`;
      if (ok) hi = mid;
      else lo = mid + 1;
      t.snap(
        ok
          ? `With capacity ${mid} the packages need ${plural(need, 'day')} ≤ ${days}: it works. Anything bigger is pointless, so the range shrinks from ${before} to ${lo} … ${hi}.`
          : `With capacity ${mid} the packages need ${plural(need, 'day')} > ${days}: too small. Everything up to ${mid} fails too, so the range shrinks from ${before} to ${lo} … ${hi}.`,
        ok ? 4 : 5,
        { mid, 'days needed': need, lo, hi },
      );
    }
    plan = loadDays(w, lo);
    done = true;
    return t.finish(
      `Only ${lo} is left: the smallest capacity that works is ${lo}. We tested ${plural(tried.length, 'capacity', 'capacities')} instead of checking every one.`,
      6,
      { answer: lo, tested: tried.length },
    );
  },
};
