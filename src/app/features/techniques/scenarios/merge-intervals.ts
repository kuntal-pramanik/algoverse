import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';

interface Interval {
  readonly id: number;
  readonly from: number;
  readonly to: number;
}

export function parseIntervals(text: string | undefined): Interval[] {
  const parts = (text ?? '')
    .split(/[,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) throw new InputError('Enter some intervals, e.g. 1-4, 3-6.');
  if (parts.length > 10) throw new InputError('Please use at most 10 intervals.');
  return parts.map((p, id) => {
    const m = /^(\d{1,3})\s*-\s*(\d{1,3})$/.exec(p);
    if (!m) throw new InputError(`"${p}" is not an interval. Write start-end, e.g. 3-6.`);
    const [from, to] = [Number(m[1]), Number(m[2])];
    if (from > to) throw new InputError(`"${p}" ends before it starts.`);
    return { id, from, to };
  });
}

export const MERGE_INTERVALS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'merge-intervals',
  legend: [
    { state: 'compare', label: 'Current interval' },
    { state: 'active', label: 'Last merged block' },
    { state: 'visited', label: 'Already used' },
    { state: 'found', label: 'Result' },
  ],
  fields: [
    {
      id: 'intervals',
      label: 'Intervals (start-end)',
      kind: 'text',
      default: '8-10, 1-3, 2-6, 15-18, 9-12',
    },
  ],
  examples: [
    { label: 'Touching ends', values: { intervals: '1-4, 4-5, 7-9' } },
    { label: 'One covers all', values: { intervals: '1-20, 3-5, 8-12, 15-18' } },
  ],
  code: () => [
    'sort intervals by start',
    'merged ← [first interval]',
    'for each next interval (s, e)',
    '  last ← merged.last',
    '  if s ≤ last.end: last.end ← max(last.end, e)   ▸ overlap',
    '  else: merged.push((s, e))                     ▸ gap',
    'return merged',
  ],
  random: (rand) => ({
    intervals: Array.from({ length: randomInt(rand, 4, 7) }, () => {
      const s = randomInt(rand, 0, 24);
      return `${s}-${s + randomInt(rand, 1, 6)}`;
    }).join(', '),
  }),
  run: (v) => {
    let list = parseIntervals(v['intervals']);
    const count = list.length;
    const max = Math.max(...list.map((i) => i.to));
    const merged: Interval[] = [];
    let used = 0;
    let current = -1;
    let done = false;
    const t = new SceneTracer(() => {
      const span = (i: Interval, state: VisualState) => ({
        id: String(i.id),
        label: `${i.from}–${i.to}`,
        from: i.from,
        to: i.to,
        state,
      });
      return {
        chips: [{ label: 'blocks', value: merged.length }],
        panels: [
          {
            kind: 'spans' as const,
            label: 'intervals',
            min: 0,
            max,
            spans: list.map((i, k) =>
              span(i, k === current ? 'compare' : k < used ? 'visited' : 'default'),
            ),
          },
          {
            kind: 'spans' as const,
            label: 'merged',
            min: 0,
            max,
            spans: merged.map((i, k) =>
              span(i, done ? 'found' : k === merged.length - 1 ? 'active' : 'sorted'),
            ),
          },
        ],
      };
    });
    t.snap(
      'Goal: join intervals that overlap, like finding the busy blocks in a calendar. Checking every pair would be O(n²); after sorting by start, an interval can only overlap the block built just before it.',
      -1,
      { intervals: count },
    );
    list = [...list].sort((a, b) => a.from - b.from || a.to - b.to);
    t.snap(
      'Sort by start. From now on every next interval starts at or after the previous one.',
      0,
    );
    merged.push(list[0]);
    current = 0;
    used = 1;
    t.snap(`The first interval ${list[0].from}–${list[0].to} opens the first block.`, 1);
    for (let k = 1; k < list.length; k++) {
      const cur = list[k];
      const last = merged[merged.length - 1];
      current = k;
      t.snap(
        `Compare ${cur.from}–${cur.to} with the last block ${last.from}–${last.to}: does it start before the block ends?`,
        3,
        { start: cur.from, 'last.end': last.to },
      );
      if (cur.from <= last.to) {
        const to = Math.max(last.to, cur.to);
        merged[merged.length - 1] = { ...last, to };
        t.snap(
          `${cur.from} ≤ ${last.to}: they overlap. The block ends at max(${last.to}, ${cur.to}) = ${to}.`,
          4,
          { 'last.end': to },
        );
      } else {
        merged.push(cur);
        t.snap(
          `${cur.from} > ${last.to}: there is a gap, so the old block is final and a new one starts.`,
          5,
          { blocks: merged.length },
        );
      }
      used = k + 1;
    }
    current = -1;
    done = true;
    return t.finish(
      `${plural(count, 'interval')} became ${plural(merged.length, 'block')}: ${merged.map((m) => `${m.from}–${m.to}`).join(', ')}. Sorting costs O(n log n), the sweep only O(n).`,
      6,
      { blocks: merged.length, result: merged.map((m) => `${m.from}-${m.to}`).join(' ') },
    );
  },
};
