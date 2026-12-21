import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { Pt, Seg, crossing, intersects, parsePoints, round1 } from './segments';

export function parseSegments(text: string | undefined): Seg[] {
  const parts = (text ?? '').split(';').filter((p) => p.trim());
  if (parts.length < 2) throw new InputError('Enter at least 2 segments, separated by ";".');
  if (parts.length > 9) throw new InputError('Please use at most 9 segments.');
  return parts.map((p, i) => {
    const id = String.fromCharCode(65 + i);
    const [a, b] = parsePoints(p, 2, 2);
    if (a.x === b.x)
      throw new InputError(
        `Segment ${id} is vertical. Give its ends different x values – the sweep needs a clear left and right end.`,
      );
    return a.x < b.x ? { id, a, b } : { id, a: b, b: a };
  });
}

const heightAt = (s: Seg, x: number): number =>
  s.a.y + ((x - s.a.x) / (s.b.x - s.a.x)) * (s.b.y - s.a.y);
const slope = (s: Seg): number => (s.b.y - s.a.y) / (s.b.x - s.a.x);

export const SWEEP_LINE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'sweep-line',
  legend: [
    { state: 'active', label: 'On the sweep line' },
    { state: 'compare', label: 'Neighbours being tested' },
    { state: 'visited', label: 'Finished' },
    { state: 'found', label: 'Intersecting pair' },
  ],
  fields: [
    {
      id: 'segments',
      label: 'Segments (two points each, separated by ;)',
      kind: 'text',
      default: '5,80 45,90; 10,20 60,35; 20,60 90,70; 50,50 85,15; 65,10 95,40',
    },
  ],
  examples: [
    {
      label: 'No intersection',
      values: { segments: '5,10 60,20; 10,30 90,45; 20,60 70,50; 40,80 95,85' },
    },
  ],
  code: () => [
    'events ← all left and right ends, sorted by x',
    'active ← empty, ordered from bottom to top',
    'for each event',
    '  left end of s: insert s; test s with the neighbours below and above',
    '  right end of s: its two neighbours meet – test them; remove s',
    '  if a test succeeds: report the pair and stop',
    'no test succeeded: no two segments intersect',
  ],
  random: (rand) => ({
    segments: Array.from({ length: randomInt(rand, 5, 7) }, () => {
      const x = randomInt(rand, 2, 70);
      const y = randomInt(rand, 5, 95);
      const y2 = Math.min(98, Math.max(2, y + randomInt(rand, -25, 25)));
      return `${x},${y} ${x + randomInt(rand, 12, 28)},${y2}`;
    }).join('; '),
  }),
  run: (v) => {
    const segs = parseSegments(v['segments']);
    const events = segs
      .flatMap((s) => [
        { x: s.a.x, left: true, s },
        { x: s.b.x, left: false, s },
      ])
      .sort((p, q) => p.x - q.x || Number(q.left) - Number(p.left) || p.s.id.localeCompare(q.s.id));
    let active: Seg[] = [];
    const finished = new Set<string>();
    let marks: Record<string, VisualState> = {};
    let x = 0;
    let tests = 0;
    let hit: Pt | null = null;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'pairs tested', value: tests },
        { label: 'all pairs', value: (segs.length * (segs.length - 1)) / 2 },
      ],
      panels: [
        {
          kind: 'plane' as const,
          label: 'plane',
          sweepX: x,
          segments: segs.map((s) => ({
            id: s.id,
            x1: s.a.x,
            y1: s.a.y,
            x2: s.b.x,
            y2: s.b.y,
            state:
              marks[s.id] ??
              (active.includes(s) ? 'active' : finished.has(s.id) ? 'visited' : 'default'),
          })),
          points: [
            ...segs.map((s) => ({
              id: s.id,
              x: s.a.x,
              y: s.a.y,
              label: s.id,
              state: marks[s.id] ?? ('default' as const),
            })),
            ...(hit ? [{ id: 'X', ...hit, label: 'X', state: 'found' as const }] : []),
          ],
        },
        cellsPanel(
          'active segments, bottom → top',
          active.map((s) => s.id),
          Object.fromEntries(active.map((s, i) => [i, marks[s.id] ?? 'active'])),
        ),
      ],
    }));
    t.snap(
      `Goal: do any two of ${segs.length} segments intersect? Slide a vertical line from left to right. Two segments can only meet if they become direct neighbours on that line – so only neighbours need a test.`,
      0,
      { segments: segs.length },
    );
    const test = (s: Seg | undefined, u: Seg | undefined, line: number): boolean => {
      if (!s || !u) return false;
      tests++;
      marks = { [s.id]: 'compare', [u.id]: 'compare' };
      const yes = intersects(s, u);
      t.snap(
        `${s.id} and ${u.id} are neighbours now. Do they intersect? ${yes ? 'Yes!' : 'No.'}`,
        line,
        { x, pair: s.id + u.id, intersect: yes },
      );
      if (yes) {
        marks = { [s.id]: 'found', [u.id]: 'found' };
        hit = crossing(s, u);
      }
      return yes;
    };
    for (const e of events) {
      x = e.x;
      const { s } = e;
      let pair: [Seg, Seg] | null = null;
      if (e.left) {
        const y = s.a.y;
        let i = 0;
        while (
          i < active.length &&
          (heightAt(active[i], x) < y - 1e-9 ||
            (Math.abs(heightAt(active[i], x) - y) < 1e-9 && slope(active[i]) < slope(s)))
        )
          i++;
        active = [...active.slice(0, i), s, ...active.slice(i)];
        marks = { [s.id]: 'new' };
        t.snap(
          `x = ${x}: ${s.id} begins at height ${y}. Insert it between its neighbours on the sweep line: ${active.map((q) => q.id).join(', ')}.`,
          3,
          { x, active: active.length },
        );
        for (const other of [active[i - 1], active[i + 1]])
          if (!pair && test(other, s, 3)) pair = [other, s];
      } else {
        const i = active.indexOf(s);
        const [below, above] = [active[i - 1], active[i + 1]];
        active = active.filter((q) => q !== s);
        finished.add(s.id);
        marks = {};
        t.snap(
          `x = ${x}: ${s.id} ends and leaves.${below && above ? ` That makes ${below.id} and ${above.id} neighbours.` : ' No new neighbours arise.'}`,
          4,
          { x, active: active.length },
        );
        if (test(below, above, 4)) pair = [below, above];
      }
      if (pair)
        return t.finish(
          `${pair[0].id} and ${pair[1].id} intersect${hit ? ` at about (${round1((hit as Pt).x)}, ${round1((hit as Pt).y)})` : ' (they overlap on one line)'}. Found after ${plural(tests, 'test')}; sorting and the ordered set make the whole sweep O(n log n).`,
          5,
          { intersect: true, pair: pair.map((p) => p.id).join(''), tests },
        );
    }
    marks = {};
    x = 100;
    return t.finish(
      `The line passed every end point and no neighbours ever met: no two segments intersect. ${plural(tests, 'test')} instead of ${(segs.length * (segs.length - 1)) / 2} pairs.`,
      6,
      { intersect: false, tests },
    );
  },
};
