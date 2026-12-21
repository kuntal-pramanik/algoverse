import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseInts } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';

export const TRAPPING_RAIN: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'trapping-rain',
  legend: [
    { state: 'wall', label: 'Wall' },
    { state: 'frontier', label: 'Trapped water' },
    { state: 'active', label: 'Pointers l and r' },
    { state: 'found', label: 'Water added now' },
  ],
  fields: [
    {
      id: 'heights',
      label: 'Wall heights',
      kind: 'text',
      default: '0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1',
    },
  ],
  examples: [
    { label: 'One deep pit', values: { heights: '5, 0, 0, 0, 4' } },
    { label: 'No water', values: { heights: '1, 2, 3, 4, 3, 1' } },
  ],
  code: () => [
    'l ← 0; r ← n − 1; maxL ← maxR ← 0; water ← 0',
    'while l ≤ r',
    '  if maxL ≤ maxR               ▸ left side is the limit',
    '    maxL ← max(maxL, h[l]); water += maxL − h[l]; l++',
    '  else                         ▸ right side is the limit',
    '    maxR ← max(maxR, h[r]); water += maxR − h[r]; r−−',
    'return water',
  ],
  random: (rand) => ({
    heights: Array.from({ length: randomInt(rand, 8, 14) }, () => randomInt(rand, 0, 7)).join(', '),
  }),
  run: (v) => {
    const h = parseInts(v['heights'], {
      what: 'heights',
      minCount: 3,
      maxCount: 18,
      lo: 0,
      hi: 10,
    });
    const n = h.length;
    const top = Math.max(1, ...h);
    const water = new Array<number>(n).fill(0);
    let l = 0;
    let r = n - 1;
    let maxL = 0;
    let maxR = 0;
    let total = 0;
    let fresh = -1;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'maxL', value: maxL },
        { label: 'maxR', value: maxR },
        { label: 'water', value: total },
      ],
      panels: [
        matrixPanel(
          'side view',
          Array.from({ length: top }, () => h.map(() => '')),
          (row, c): VisualState | undefined => {
            const level = top - row;
            if (level <= h[c]) return (c === l || c === r) && l <= r ? 'active' : 'wall';
            if (level <= h[c] + water[c]) return c === fresh ? 'found' : 'frontier';
            return undefined;
          },
          {
            cols: h.map((x, c) => (c === l && l <= r ? 'l' : c === r && l <= r ? 'r' : String(x))),
            cellSize: 32,
          },
        ),
      ],
    }));
    t.snap(
      'Goal: how much rain stays between the walls? Above a spot the water rises to the lower of the tallest wall on its left and the tallest on its right. Two pointers know the limiting side without precomputing both.',
      0,
      { n },
    );
    while (l <= r) {
      const left = maxL <= maxR;
      const i = left ? l : r;
      const before = left ? maxL : maxR;
      const max = Math.max(before, h[i]);
      const add = max - h[i];
      if (left) maxL = max;
      else maxR = max;
      water[i] = add;
      total += add;
      fresh = i;
      const name = left ? 'maxL' : 'maxR';
      const why = left
        ? `maxL = ${before} ≤ maxR = ${maxR}, so the left side decides.`
        : `maxR = ${before} < maxL = ${maxL}, so the right side decides.`;
      t.snap(
        add
          ? `${why} Spot ${i} has height ${h[i]}: water = ${name} − h = ${max} − ${h[i]} = ${add}. Total ${total}.`
          : `${why} Spot ${i} has height ${h[i]}, the highest from this side so far (${name} = ${max}): no water on top.`,
        left ? 3 : 5,
        { i, 'h[i]': h[i], maxL, maxR, add, total },
      );
      if (left) l++;
      else r--;
    }
    fresh = -1;
    return t.finish(
      `${plural(total, 'unit')} of water stay trapped. Every spot was visited once: O(n) time and O(1) extra memory.`,
      6,
      { water: total },
    );
  },
};
