import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { PlaneSegment } from '../../../ui/plane-view/plane-view';
import { SceneTracer, matrixPanel } from '../../../ui/scene-view/scene';
import { Pt, Seg, crossing, intersects, orient, parsePoints, round1 } from './segments';

export const LINE_INTERSECTION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'line-intersection',
  legend: [
    { state: 'active', label: 'Segment we stand on' },
    { state: 'compare', label: 'Point being tested' },
    { state: 'found', label: 'Intersection' },
    { state: 'removed', label: 'No intersection' },
  ],
  fields: [
    { id: 'ab', label: 'Segment AB (two points)', kind: 'text', default: '10,15 85,80' },
    { id: 'cd', label: 'Segment CD (two points)', kind: 'text', default: '15,75 80,20' },
  ],
  examples: [
    { label: 'They miss', values: { ab: '10,10 40,40', cd: '50,80 90,30' } },
    { label: 'They touch', values: { ab: '10,10 90,50', cd: '50,30 50,90' } },
    { label: 'On one line', values: { ab: '10,10 60,60', cd: '40,40 90,90' } },
  ],
  code: () => [
    'turn(p, q, r) ← (q − p) × (r − p)   ▸ left > 0, right < 0',
    'd1 ← turn(A, B, C); d2 ← turn(A, B, D)',
    'd3 ← turn(C, D, A); d4 ← turn(C, D, B)',
    'if d1, d2 differ in sign and d3, d4 differ in sign: cross',
    'if some d = 0 and that point lies within the other segment: touch',
    'otherwise: no intersection',
  ],
  random: (rand) => {
    const p = () => `${randomInt(rand, 5, 95)},${randomInt(rand, 5, 95)}`;
    return { ab: `${p()} ${p()}`, cd: `${p()} ${p()}` };
  },
  run: (v) => {
    const [a, b] = parsePoints(v['ab'], 2, 2);
    const [c, d] = parsePoints(v['cd'], 2, 2);
    const s: Seg = { id: 'AB', a, b };
    const u: Seg = { id: 'CD', a: c, b: d };
    for (const x of [s, u])
      if (x.a.x === x.b.x && x.a.y === x.b.y)
        throw new InputError(`${x.id} needs two different end points.`);
    const names: [string, Pt][] = [
      ['A', a],
      ['B', b],
      ['C', c],
      ['D', d],
    ];
    const rows: (string | number)[][] = [];
    let state: Record<string, VisualState> = {};
    let helper: PlaneSegment[] = [];
    let hit: Pt | null = null;
    const t = new SceneTracer(() => ({
      panels: [
        {
          kind: 'plane' as const,
          label: 'segments',
          points: [
            ...names.map(([id, p]) => ({
              id,
              ...p,
              label: id,
              state: state[id] ?? ('default' as const),
            })),
            ...(hit ? [{ id: 'X', ...hit, label: 'X', state: 'found' as const }] : []),
          ],
          segments: [
            ...[s, u].map((x) => ({
              id: x.id,
              x1: x.a.x,
              y1: x.a.y,
              x2: x.b.x,
              y2: x.b.y,
              state: state[x.id] ?? ('default' as const),
            })),
            ...helper,
          ],
        },
        ...(rows.length
          ? [
              matrixPanel(
                'turns',
                rows.map((r) => [...r]),
                () => undefined,
                { cols: ['test', 'value', 'side'], cellSize: 88 },
              ),
            ]
          : []),
      ],
    }));
    t.snap(
      'Goal: do two segments cross? Solving line equations needs divisions and special cases. Instead ask four yes/no questions: standing on one segment, do the ends of the other lie on different sides?',
      0,
    );
    const turns: number[] = [];
    const test = (base: Seg, name: string, p: Pt, line: number) => {
      const val = orient(base.a, base.b, p);
      turns.push(val);
      const side = val > 0 ? 'left' : val < 0 ? 'right' : 'on the line';
      rows.push([`${base.id} → ${name}`, val, side]);
      state = { [base.id]: 'active', [name]: 'compare' };
      helper = [
        {
          id: 'help',
          x1: base.b.x,
          y1: base.b.y,
          x2: p.x,
          y2: p.y,
          dashed: true,
          state: 'compare',
        },
      ];
      t.snap(
        `Walk from ${base.id[0]} to ${base.id[1]} and turn towards ${name}: (${base.b.x - base.a.x} · ${p.y - base.a.y}) − (${base.b.y - base.a.y} · ${p.x - base.a.x}) = ${val}, so ${name} lies ${side === 'on the line' ? 'exactly on the line' : `to the ${side}`}.`,
        line,
        { [`d${turns.length}`]: val },
      );
    };
    test(s, 'C', c, 1);
    test(s, 'D', d, 1);
    test(u, 'A', a, 2);
    test(u, 'B', b, 2);
    helper = [];
    const [d1, d2, d3, d4] = turns.map(Math.sign);
    const proper = d1 * d2 < 0 && d3 * d4 < 0;
    if (intersects(s, u)) {
      state = { AB: 'found', CD: 'found' };
      hit = crossing(s, u);
      if (proper)
        return t.finish(
          `C and D are on different sides of AB, and A and B on different sides of CD: the segments cross, at about (${round1(hit!.x)}, ${round1(hit!.y)}).`,
          3,
          { intersect: true, x: round1(hit!.x), y: round1(hit!.y) },
        );
      return t.finish(
        hit
          ? `One turn is 0 and that point lies within the other segment: they touch at (${round1(hit.x)}, ${round1(hit.y)}).`
          : 'All turns are 0: both segments lie on one line, and they overlap.',
        4,
        { intersect: true },
      );
    }
    state = { AB: 'removed', CD: 'removed' };
    return t.finish(
      d1 * d2 > 0
        ? 'C and D lie on the same side of AB, so CD never reaches it: no intersection.'
        : d3 * d4 > 0
          ? 'A and B lie on the same side of CD, so AB stops before reaching it: no intersection.'
          : 'A point lies on the other line but outside the segment: no intersection.',
      5,
      { intersect: false },
    );
  },
};
