import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { SceneTracer, itemsPanel } from '../../../ui/scene-view/scene';

export const QUICKSELECT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'quickselect',
  legend: [
    { state: 'pivot', label: 'Pivot' },
    { state: 'compare', label: 'Being compared' },
    { state: 'active', label: 'Smaller than the pivot' },
    { state: 'muted', label: 'Thrown away' },
    { state: 'found', label: 'Answer' },
  ],
  fields: [
    { id: 'values', label: 'Numbers', kind: 'text', default: '7, 2, 9, 4, 11, 5, 8, 3' },
    { id: 'k', label: 'k (k-th smallest)', kind: 'number', default: '3', min: 1, max: 16 },
  ],
  examples: [{ label: 'Worst case (sorted)', values: { values: '1, 2, 3, 4, 5, 6, 7', k: '1' } }],
  code: () => [
    'lo ← 0; hi ← n − 1; goal ← k − 1',
    'repeat',
    '  pivot ← a[hi]; i ← lo',
    '  for j ← lo to hi − 1',
    '    if a[j] < pivot: swap(a[i], a[j]); i++',
    '  swap(a[i], a[hi])          ▸ pivot lands at i',
    '  if i = goal: return a[i]',
    '  if goal < i: hi ← i − 1     ▸ keep the left part',
    '  else: lo ← i + 1           ▸ keep the right part',
  ],
  random: (rand) => {
    const n = randomInt(rand, 7, 11);
    return {
      values: Array.from({ length: n }, () => randomInt(rand, 1, 60)).join(', '),
      k: String(randomInt(rand, 1, n)),
    };
  },
  run: (v) => {
    const a = parseInts(v['values'], { minCount: 2, maxCount: 16 }).map((value, id) => ({
      id,
      value,
    }));
    const k = parseOneInt(v['k'], 'k', 1, 16);
    if (k > a.length) throw new InputError(`k must be at most ${a.length}, the number of values.`);
    const goal = k - 1;
    let lo = 0;
    let hi = a.length - 1;
    let comparisons = 0;
    let marks: Record<number, VisualState> = {};
    let pointers: CellPointer[] = [];
    const t = new SceneTracer(() => {
      const all: Record<number, VisualState> = { ...marks };
      a.forEach((_, i) => {
        if (i < lo || i > hi) all[i] = 'muted';
      });
      return {
        chips: [
          { label: 'k', value: k },
          { label: 'comparisons', value: comparisons },
        ],
        panels: [itemsPanel('array', a, all, pointers)],
      };
    });
    t.snap(
      `Goal: find the ${k}-th smallest value without sorting everything. Quickselect partitions like quicksort, but then continues only on the side that contains the answer – index ${goal} once the array were sorted.`,
      0,
      { k, goal, n: a.length },
    );
    for (;;) {
      const pivot = a[hi].value;
      let i = lo;
      marks = { [hi]: 'pivot' };
      pointers = [{ index: i, label: 'i', tone: 'active' }];
      t.snap(`Take the last value of [${lo}..${hi}] as pivot: ${pivot}.`, 2, { lo, hi, pivot });
      const zone = () => Object.fromEntries(range(lo, i - 1).map((x) => [x, 'active' as const]));
      for (let j = lo; j < hi; j++) {
        comparisons++;
        const less = a[j].value < pivot;
        const value = a[j].value;
        marks = { ...zone(), [hi]: 'pivot', [j]: 'compare' };
        pointers = [
          { index: i, label: 'i', tone: 'active' },
          { index: j, label: 'j', tone: 'compare' },
        ];
        if (!less) {
          t.snap(`${value} ≥ ${pivot}: it belongs on the right, so leave it.`, 3, { i, j, pivot });
          continue;
        }
        [a[i], a[j]] = [a[j], a[i]];
        i++;
        marks = { ...zone(), [hi]: 'pivot' };
        pointers = [{ index: i, label: 'i', tone: 'active' }, pointers[1]];
        t.snap(`${value} < ${pivot}: move it into the "smaller" zone on the left.`, 4, {
          i,
          j,
          pivot,
        });
      }
      [a[i], a[hi]] = [a[hi], a[i]];
      marks = { ...zone(), [i]: 'pivot' };
      pointers = [{ index: i, label: 'i', tone: 'pivot' }];
      t.snap(
        `Put the pivot between both zones. ${pivot} is now exactly where it would be in the sorted array: index ${i}.`,
        5,
        { i, goal },
      );
      if (i === goal) {
        lo = hi = i;
        marks = { [i]: 'found' };
        return t.finish(
          `Index ${i} is the index we want, so the ${k}-th smallest value is ${pivot}. It took ${comparisons} comparisons and the rest was never sorted.`,
          6,
          { answer: pivot, comparisons },
        );
      }
      const left = goal < i;
      if (left) hi = i - 1;
      else lo = i + 1;
      marks = {};
      pointers = [];
      t.snap(
        left
          ? `${goal} < ${i}: the answer is on the left. Throw the pivot and everything right of it away.`
          : `${goal} > ${i}: the answer is on the right. Throw the pivot and everything left of it away.`,
        left ? 7 : 8,
        { lo, hi, goal },
      );
    }
  },
};

const range = (lo: number, hi: number): number[] =>
  Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => lo + i);
