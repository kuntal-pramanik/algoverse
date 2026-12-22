import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { PlanePoint, PlaneSegment } from '../../../ui/plane-view/plane-view';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';

const MAX_STONES = 12;

const CODE = [
  'dp[i] = min over j < i of dp[j] + (h[i] − h[j])² + C,  dp[1] = 0',
  '  = h[i]² + C + min over j of m_j · h[i] + b_j  with line j: m_j = −2·h[j], b_j = dp[j] + h[j]²',
  'query x = h[i]: while the 2nd line of the deque is not higher at x: pop the front',
  'dp[i] = (front line at x) + h[i]² + C',
  'add line i: while the last line is never the lowest (its neighbours hide it): pop the back',
  'push line i at the back of the deque',
  'h grows, so queries move right and slopes fall: every line is pushed and popped at most once → O(n)',
];

interface Line {
  readonly j: number;
  readonly m: number;
  readonly b: number;
}

const at = (l: Line, x: number) => l.m * x + l.b;

/** The last line `l2` is never the minimum once `l3` (smaller slope) follows `l1`. */
const hidden = (l1: Line, l2: Line, l3: Line) =>
  (l3.b - l1.b) * (l1.m - l2.m) <= (l2.b - l1.b) * (l1.m - l3.m);

/** The plain O(n²) DP (the answer the trick must match). */
export function frogPlain(h: readonly number[], c: number): number[] {
  const dp = [0];
  for (let i = 1; i < h.length; i++) {
    let best = Infinity;
    for (let j = 0; j < i; j++) best = Math.min(best, dp[j] + (h[i] - h[j]) ** 2 + c);
    dp.push(best);
  }
  return dp;
}

function parseHeights(text: string | undefined): number[] {
  const h = parseInts(text, { what: 'heights', minCount: 2, maxCount: MAX_STONES, lo: 1, hi: 999 });
  for (let i = 1; i < h.length; i++)
    if (h[i] <= h[i - 1])
      throw new InputError(
        `The heights must grow from left to right (${h[i - 1]} is followed by ${h[i]}): the trick needs the slopes −2·h[j] to fall.`,
      );
  return h;
}

export const CONVEX_HULL_TRICK: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'convex-hull-trick',
  legend: [
    { state: 'active', label: 'Line in the deque (on the hull)' },
    { state: 'found', label: 'Lowest line at x – gives dp[i]' },
    { state: 'compare', label: 'Line being tested' },
    { state: 'new', label: 'Line just added' },
    { state: 'removed', label: 'Popped now' },
    { state: 'muted', label: 'Popped earlier: never needed again' },
  ],
  fields: [
    {
      id: 'h',
      label: 'Stone heights h (growing)',
      kind: 'text',
      default: '1 3 4 5 10 11 12 13',
    },
    { id: 'c', label: 'Cost C per jump', kind: 'number', default: '5', min: 0, max: 999 },
  ],
  examples: [
    { label: 'Even steps, big C', values: { h: '1 2 3 4 5', c: '6' } },
    { label: 'Long gaps', values: { h: '2 9 10 30 31 33 60 61 90', c: '40' } },
  ],
  help: 'A frog jumps from stone 1 to stone n, always to the right; a jump from j to i costs (h[i] − h[j])² + C. The plain DP tries every earlier stone. Rewritten, every earlier stone j is a straight line, and dp[i] needs the lowest line at x = h[i] – the lower hull of the lines answers that at once.',
  code: () => CODE,
  random: (rand, v) => {
    const n = randomInt(rand, 3, MAX_STONES);
    let x = 0;
    const h = Array.from({ length: n }, () => (x += randomInt(rand, 1, 12)));
    return { ...v, h: h.join(' '), c: String(randomInt(rand, 0, 60)) };
  },
  run: (v) => {
    const h = parseHeights(v['h']);
    const C = parseOneInt(v['c'], 'the cost C', 0, 999);
    const n = h.length;
    const plain = frogPlain(h, C);

    // fixed scale: every final line over [h[0], h[n−1]]
    const all: Line[] = plain.map((d, j) => ({ j, m: -2 * h[j], b: d + h[j] ** 2 }));
    const x0 = h[0];
    const x1 = h[n - 1];
    const ys = all.flatMap((l) => [at(l, x0), at(l, x1)]);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const sx = (x: number) => 4 + (92 * (x - x0)) / Math.max(1, x1 - x0);
    const sy = (y: number) => 4 + (92 * (y - y0)) / Math.max(1, y1 - y0);

    const dp: (number | null)[] = new Array<number | null>(n).fill(null);
    let lines: Line[] = [];
    let deque: Line[] = [];
    const looks = new Map<number, VisualState>();
    let dpMarks: Record<number, VisualState> = {};
    let query: { x: number; y: number } | null = null;
    let evals = 0;

    const t = new SceneTracer(() => {
      const segments: PlaneSegment[] = lines.map((l) => {
        const state =
          looks.get(l.j) ?? (deque.some((d) => d.j === l.j) ? 'active' : ('muted' as VisualState));
        return {
          id: `line ${l.j}`,
          x1: sx(x0),
          y1: sy(at(l, x0)),
          x2: sx(x1),
          y2: sy(at(l, x1)),
          state,
          dashed: state === 'muted',
        };
      });
      const points: PlanePoint[] = h.map((x, i) => ({
        id: `h${i}`,
        x: sx(x),
        y: 0,
        label: `h${i + 1}`,
        state: query && query.x === x ? 'found' : 'muted',
      }));
      if (query)
        points.push({ id: 'q', x: sx(query.x), y: sy(query.y), label: 'min', state: 'found' });
      return {
        chips: [
          { label: 'lines in deque', value: deque.length },
          { label: 'lines evaluated', value: evals },
          { label: 'plain DP would evaluate', value: (n * (n - 1)) / 2 },
        ],
        panels: [
          {
            kind: 'plane',
            label: `lines y = m·x + b for x from ${x0} to ${x1} (one per stone)`,
            points,
            segments,
          },
          cellsPanel(
            'deque: lower hull, front → back',
            deque.length ? deque.map((l) => `L${l.j + 1}`) : ['–'],
            Object.fromEntries(
              deque.map((l, i) => [i, looks.get(l.j) ?? (i === 0 ? 'found' : 'active')]),
            ),
            [],
            deque.map((l) => `${l.m}x+${l.b}`),
          ),
          cellsPanel(
            'dp[i] = cheapest way to reach stone i',
            dp.map((d) => (d === null ? '?' : d)),
            dpMarks,
            [],
            h.map((x) => `h=${x}`),
          ),
        ],
      };
    });

    t.snap(
      `Goal: the cheapest way for a frog to get from stone 1 to stone ${n}, where a jump from j to i costs (h[i] − h[j])² + ${C}. The plain DP tries every earlier stone: ${(n * (n - 1)) / 2} tries for ${n} stones, O(n²). Expanding the square turns each earlier stone into a straight line, and only lines on the lower hull can ever win – each is added and removed once, so the whole run is O(n).`,
      0,
      { n, C },
    );

    dp[0] = 0;
    const first: Line = { j: 0, m: -2 * h[0], b: h[0] ** 2 };
    lines = [first];
    deque = [first];
    looks.set(0, 'new');
    dpMarks = { 0: 'sorted' };
    t.snap(
      `dp[1] = 0: the frog starts on stone 1. Stone 1 becomes line L1: m = −2·${h[0]} = ${first.m}, b = dp[1] + ${h[0]}² = ${first.b}.`,
      1,
      { 'dp[1]': 0, m: first.m, b: first.b },
    );
    looks.clear();

    for (let i = 1; i < n; i++) {
      const x = h[i];
      dpMarks = { [i]: 'compare' };
      while (deque.length >= 2) {
        const a = at(deque[0], x);
        const b = at(deque[1], x);
        evals += 2;
        if (b > a) break;
        const gone = deque[0];
        looks.set(gone.j, 'removed');
        looks.set(deque[1].j, 'compare');
        t.snap(
          `Query x = h[${i + 1}] = ${x}: L${deque[1].j + 1} gives ${b} ≤ L${gone.j + 1}'s ${a}. Queries only move right and L${gone.j + 1} has the larger slope, so it will never be lowest again – pop it from the front.`,
          2,
          { x, [`L${gone.j + 1}(x)`]: a, [`L${deque[1].j + 1}(x)`]: b },
        );
        deque = deque.slice(1);
        looks.clear();
      }
      const best = deque[0];
      const val = at(best, x);
      evals++;
      dp[i] = val + x * x + C;
      query = { x, y: val };
      looks.set(best.j, 'found');
      dpMarks = { [i]: 'sorted' };
      t.snap(
        `The front line L${best.j + 1} is the lowest at x = ${x}: ${best.m}·${x} + ${best.b} = ${val}. dp[${i + 1}] = ${val} + ${x}² + ${C} = ${dp[i]} – the best jump is from stone ${best.j + 1}${dp[i] === plain[i] ? ' (the O(n²) DP agrees)' : ''}.`,
        3,
        { x, [`dp[${i + 1}]`]: dp[i], from: best.j + 1 },
      );
      looks.clear();
      query = null;
      if (i === n - 1) break;
      const line: Line = { j: i, m: -2 * x, b: dp[i]! + x * x };
      lines = [...lines, line];
      looks.set(i, 'new');
      while (deque.length >= 2 && hidden(deque[deque.length - 2], deque[deque.length - 1], line)) {
        const l1 = deque[deque.length - 2];
        const l2 = deque[deque.length - 1];
        looks.set(l2.j, 'removed');
        looks.set(l1.j, 'compare');
        t.snap(
          `Add L${i + 1}: m = −2·${x} = ${line.m}, b = ${dp[i]} + ${x}² = ${line.b}. L${i + 1} crosses L${l1.j + 1} at x = ${((line.b - l1.b) / (l1.m - line.m)).toFixed(1)}, no later than L${l2.j + 1} does (x = ${((l2.b - l1.b) / (l1.m - l2.m)).toFixed(1)}). So L${l2.j + 1} is never the lowest line: pop it from the back.`,
          4,
          { m: line.m, b: line.b },
        );
        deque = deque.slice(0, -1);
        looks.delete(l2.j);
        looks.delete(l1.j);
      }
      deque = [...deque, line];
      t.snap(
        `Push L${i + 1} (m = ${line.m}, b = ${line.b}) at the back. Its slope is the smallest so far, so it will be lowest for the largest x. The deque holds ${plural(deque.length, 'line')}.`,
        5,
        { m: line.m, b: line.b, deque: deque.length },
      );
      looks.clear();
    }
    dpMarks = Object.fromEntries(dp.map((_, i) => [i, 'sorted']));
    const answer = dp[n - 1]!;
    const same = dp.every((d, i) => d === plain[i]);
    return t.finish(
      `The cheapest way to stone ${n} costs ${answer}${same ? ', the same as the plain DP' : ''}. The trick evaluated ${evals} lines instead of ${(n * (n - 1)) / 2}: each line was pushed once and popped at most once, so the work grows like n, not n². With queries in any order, binary-search the hull (O(n log n)) or use a Li Chao tree.`,
      6,
      { answer, evals, plain: (n * (n - 1)) / 2, same },
    );
  },
};
