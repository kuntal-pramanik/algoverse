import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseInts } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel } from '../../../ui/scene-view/scene';
import { ValueHeap } from './value-heap';

export const RUNNING_MEDIAN: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'running-median',
  legend: [
    { state: 'compare', label: 'Arriving now' },
    { state: 'new', label: 'Just placed' },
    { state: 'swap', label: 'Moved to balance' },
    { state: 'found', label: 'Gives the median' },
  ],
  fields: [
    { id: 'stream', label: 'Stream of numbers', kind: 'text', default: '5, 15, 1, 3, 8, 7, 9, 2' },
  ],
  examples: [{ label: 'Rising stream', values: { stream: '1, 2, 3, 4, 5, 6' } }],
  code: () => [
    'low ← max-heap (smaller half); high ← min-heap (larger half)',
    'for each x in the stream',
    '  if low is empty or x ≤ low.top: low.push(x)',
    '  else: high.push(x)',
    '  if |low| > |high| + 1: high.push(low.pop())',
    '  if |high| > |low|: low.push(high.pop())',
    '  median ← |low| > |high| ? low.top : (low.top + high.top) / 2',
  ],
  random: (rand) => ({
    stream: Array.from({ length: randomInt(rand, 6, 10) }, () => randomInt(rand, 1, 60)).join(', '),
  }),
  run: (v) => {
    const xs = parseInts(v['stream'], { maxCount: 14 });
    const low = new ValueHeap('max');
    const high = new ValueHeap('min');
    const medians: number[] = [];
    let at = -1;
    let marks: Record<number, VisualState> = {};
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'median', value: medians.length ? medians[medians.length - 1] : '–' },
        { label: '|low|', value: low.size },
        { label: '|high|', value: high.size },
      ],
      panels: [
        cellsPanel(
          'stream',
          xs,
          Object.fromEntries(
            xs.map((_, i) => [i, i === at ? 'compare' : i < at ? 'visited' : undefined]),
          ),
          [],
          xs.map((_, i) => (medians[i] === undefined ? '' : `m ${medians[i]}`)),
        ),
        low.panel('low – smaller half, biggest on top', (it) => marks[it.id]),
        high.panel('high – larger half, smallest on top', (it) => marks[it.id]),
      ],
    }));
    t.snap(
      'Goal: know the median after every new number without re-sorting. Keep the smaller half in a max-heap and the larger half in a min-heap: the middle values are always on top.',
      0,
      { n: xs.length },
    );
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      at = i;
      const toLow = !low.size || x <= low.top;
      const reason = !low.size ? 'low is empty' : toLow ? `${x} ≤ ${low.top}` : `${x} > ${low.top}`;
      (toLow ? low : high).push({ id: i, value: x });
      marks = { [i]: 'new' };
      t.snap(
        `${x} arrives. ${reason}, so it goes to the ${toLow ? 'smaller' : 'larger'} half.`,
        toLow ? 2 : 3,
        { x, low: low.size, high: high.size },
      );
      if (low.size > high.size + 1 || high.size > low.size) {
        const fromLow = low.size > high.size;
        const moved = (fromLow ? low : high).pop();
        (fromLow ? high : low).push(moved);
        marks = { [moved.id]: 'swap' };
        t.snap(
          `The halves are out of balance: move the top ${moved.value} from ${fromLow ? 'low to high' : 'high to low'}.`,
          fromLow ? 4 : 5,
          { low: low.size, high: high.size },
        );
      }
      const odd = low.size > high.size;
      const median = odd ? low.top : (low.top + high.top) / 2;
      medians.push(median);
      marks = { [low.items[0].id]: 'found' };
      if (!odd) marks[high.items[0].id] = 'found';
      t.snap(
        odd
          ? `${i + 1} numbers so far (odd): the median is the top of low, ${median}.`
          : `${i + 1} numbers so far (even): the median is (${low.top} + ${high.top}) / 2 = ${median}.`,
        6,
        { median },
      );
    }
    at = xs.length;
    return t.finish(
      `Medians after each number: ${medians.join(', ')}. Each step cost O(log n) instead of a full sort.`,
      6,
      { medians: medians.join(' ') },
    );
  },
};
