import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel } from '../../../ui/scene-view/scene';
import { ValueHeap } from './value-heap';

export const TOP_K: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'top-k',
  legend: [
    { state: 'compare', label: 'Current value' },
    { state: 'pivot', label: 'Heap top (weakest of the best)' },
    { state: 'new', label: 'Joined the heap' },
    { state: 'muted', label: 'Not in the top k' },
    { state: 'found', label: 'Answer' },
  ],
  fields: [
    { id: 'values', label: 'Numbers', kind: 'text', default: '4, 17, 8, 23, 5, 12, 30, 9, 15' },
    { id: 'k', label: 'k', kind: 'number', default: '3', min: 1, max: 10 },
  ],
  examples: [
    { label: 'Worst case (rising)', values: { values: '1, 2, 3, 4, 5, 6, 7, 8', k: '3' } },
  ],
  code: () => [
    'heap ← empty min-heap',
    'for each x',
    '  if |heap| < k: heap.push(x)',
    '  else if x > heap.top: heap.pop(); heap.push(x)',
    '  else: skip x',
    'heap holds the k largest; its top is the k-th largest',
  ],
  random: (rand) => ({
    values: Array.from({ length: randomInt(rand, 7, 12) }, () => randomInt(rand, 1, 99)).join(', '),
    k: String(randomInt(rand, 2, 5)),
  }),
  run: (v) => {
    const xs = parseInts(v['values'], { maxCount: 16 });
    const k = parseOneInt(v['k'], 'k', 1, 10);
    if (k > xs.length)
      throw new InputError(`k must be at most ${xs.length}, the number of values.`);
    const heap = new ValueHeap('min');
    let at = -1;
    let fresh = -1;
    let done = false;
    const t = new SceneTracer(() => {
      const inHeap = new Set(heap.items.map((i) => i.id));
      const marks: Record<number, VisualState> = {};
      xs.forEach((_, i) => {
        if (i === at) marks[i] = 'compare';
        else if (inHeap.has(i)) marks[i] = done ? 'found' : 'visited';
        else if (i < at) marks[i] = 'muted';
      });
      return {
        chips: [
          { label: 'k', value: k },
          { label: 'heap size', value: heap.size },
        ],
        panels: [
          cellsPanel('numbers', xs, marks),
          heap.panel('min-heap of the best k so far', (it, i) =>
            done ? 'found' : it.id === fresh ? 'new' : i === 0 ? 'pivot' : undefined,
          ),
        ],
      };
    });
    t.snap(
      `Goal: the ${k} largest values without sorting all ${xs.length}. Keep only ${k} candidates in a min-heap; its top is the weakest of them – the one to beat.`,
      0,
      { n: xs.length, k },
    );
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      at = i;
      fresh = -1;
      if (heap.size < k) {
        heap.push({ id: i, value: x });
        fresh = i;
        t.snap(`The heap has room (${heap.size} of ${k}): ${x} joins.`, 2, { x, top: heap.top });
      } else if (x > heap.top) {
        const out = heap.pop();
        heap.push({ id: i, value: x });
        fresh = i;
        t.snap(
          `${x} > ${out.value}: ${x} beats the weakest candidate, so ${out.value} leaves.`,
          3,
          {
            x,
            removed: out.value,
            top: heap.top,
          },
        );
      } else {
        t.snap(`${x} ≤ ${heap.top}: it cannot be among the ${k} largest, skip it.`, 4, {
          x,
          top: heap.top,
        });
      }
    }
    at = xs.length;
    done = true;
    const best = heap.items.map((i) => i.value).sort((a, b) => b - a);
    return t.finish(
      `The ${k} largest are ${best.join(', ')}; the ${k}-th largest is ${heap.top}. Cost: O(n log k) time and only O(k) memory.`,
      5,
      { result: best.join(' '), kth: heap.top },
    );
  },
};
