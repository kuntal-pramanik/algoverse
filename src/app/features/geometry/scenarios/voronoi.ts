import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { PlaneSegment } from '../../../ui/plane-view/plane-view';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';
import { Pt, parsePoints, round1 } from './segments';

type Poly = (readonly [number, number])[];
const TONES: readonly VisualState[] = ['visited', 'pivot', 'frontier', 'path', 'found', 'compare'];

/** Keeps the part of `poly` that is at least as close to `s` as to `o`. */
export function clipCloser(poly: Poly, s: Pt, o: Pt): Poly {
  // positive on the side of s
  const f = ([x, y]: readonly [number, number]) =>
    (x - o.x) ** 2 + (y - o.y) ** 2 - (x - s.x) ** 2 - (y - s.y) ** 2;
  const out: Poly = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const [fp, fq] = [f(p), f(q)];
    if (fp >= 0) out.push(p);
    if (fp * fq < 0) {
      const u = fp / (fp - fq);
      out.push([p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1])]);
    }
  });
  return out;
}

export const polygonArea = (p: Poly): number =>
  Math.abs(
    p.reduce((s, [x, y], i) => {
      const [x2, y2] = p[(i + 1) % p.length];
      return s + x * y2 - x2 * y;
    }, 0),
  ) / 2;

const BOX: Poly = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
];

/** Part of the perpendicular bisector of s and o that is inside the box. */
function bisector(s: Pt, o: Pt): PlaneSegment {
  const m = { x: (s.x + o.x) / 2, y: (s.y + o.y) / 2 };
  const d = { x: -(o.y - s.y), y: o.x - s.x };
  let lo = -Infinity;
  let hi = Infinity;
  for (const [p, q] of [
    [m.x, d.x],
    [m.y, d.y],
  ]) {
    if (!q) continue;
    const [u, w] = [-p / q, (100 - p) / q];
    lo = Math.max(lo, Math.min(u, w));
    hi = Math.min(hi, Math.max(u, w));
  }
  return {
    id: 'bisector',
    x1: m.x + lo * d.x,
    y1: m.y + lo * d.y,
    x2: m.x + hi * d.x,
    y2: m.y + hi * d.y,
    dashed: true,
    state: 'compare',
  };
}

export const VORONOI: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'voronoi',
  legend: [
    { state: 'active', label: 'Cell being cut' },
    { state: 'compare', label: 'Other site and half-way line' },
    { state: 'visited', label: 'Finished cells (various colours)' },
  ],
  fields: [
    {
      id: 'sites',
      label: 'Sites (x,y)',
      kind: 'text',
      default: '20,25 70,20 50,55 15,75 85,70 55,90',
    },
  ],
  examples: [{ label: 'A row', values: { sites: '15,50 40,50 60,50 90,50' } }],
  code: () => [
    'for each site s',
    '  cell ← the whole area',
    '  for each other site o',
    '    draw the line half-way between s and o',
    '    cut away the side that is closer to o',
    '  what is left is the cell of s',
    'every place now belongs to its nearest site',
  ],
  random: (rand) => ({
    sites: Array.from(
      { length: randomInt(rand, 5, 8) },
      () => `${randomInt(rand, 5, 95)},${randomInt(rand, 5, 95)}`,
    )
      .filter((p, i, a) => a.indexOf(p) === i)
      .join(' '),
  }),
  run: (v) => {
    const sites = parsePoints(v['sites'], 2, 10);
    if (new Set(sites.map((p) => `${p.x},${p.y}`)).size !== sites.length)
      throw new InputError('Two sites are at the same place – move one of them.');
    const name = (i: number) => String.fromCharCode(65 + i);
    const cells: { i: number; poly: Poly }[] = [];
    let current: { i: number; poly: Poly } | null = null;
    let other = -1;
    let line: PlaneSegment | null = null;
    const t = new SceneTracer(() => ({
      chips: [{ label: 'cells finished', value: `${cells.length} / ${sites.length}` }],
      panels: [
        {
          kind: 'plane' as const,
          label: 'area',
          regions: [
            ...cells.map((c) => ({
              id: name(c.i),
              points: c.poly,
              state: TONES[c.i % TONES.length],
            })),
            ...(current
              ? [{ id: name(current.i), points: current.poly, state: 'active' as const }]
              : []),
          ],
          segments: line ? [line] : [],
          points: sites.map((p, i) => ({
            id: name(i),
            ...p,
            label: name(i),
            state:
              i === current?.i
                ? ('active' as const)
                : i === other
                  ? ('compare' as const)
                  : undefined,
          })),
        },
      ],
    }));
    t.snap(
      'Goal: split the area so that every place belongs to its nearest site – like the delivery zones of shops. The border between two sites is the line half-way between them; cutting along all these lines leaves the cell of a site.',
      -1,
      { sites: sites.length },
    );
    sites.forEach((s, i) => {
      let poly = BOX;
      current = { i, poly };
      other = -1;
      line = null;
      t.snap(`Site ${name(i)}: start with the whole area.`, 1, { site: name(i) });
      // nearest sites first: they cut away most of the area
      const order = sites
        .map((p, k) => ({ k, d: Math.hypot(p.x - s.x, p.y - s.y) }))
        .filter((p) => p.k !== i)
        .sort((a, b) => a.d - b.d || a.k - b.k);
      for (const { k, d } of order) {
        const before = polygonArea(poly);
        poly = clipCloser(poly, s, sites[k]);
        const cut = before - polygonArea(poly);
        current = { i, poly };
        other = k;
        line = bisector(s, sites[k]);
        t.snap(
          cut > 0.01
            ? `${name(k)} is ${round1(d)} away. Everything beyond the half-way line is closer to ${name(k)}: cut it away (${round1(cut / 100)}% of the area).`
            : `The half-way line to ${name(k)} does not touch the cell any more: ${name(k)} is hidden behind nearer sites.`,
          cut > 0.01 ? 4 : 3,
          { site: name(i), other: name(k), 'area %': round1(polygonArea(poly) / 100) },
        );
      }
      cells.push({ i, poly });
      current = null;
      other = -1;
      line = null;
      t.snap(
        `The cell of ${name(i)} is finished: ${poly.length} corners, ${round1(polygonArea(poly) / 100)}% of the area.`,
        5,
        { site: name(i), corners: poly.length },
      );
    });
    return t.finish(
      `All ${plural(cells.length, 'cell')} fit together without gaps. Cutting every pair is easy to follow but O(n²) and more; Fortune's sweep-line algorithm builds the same picture in O(n log n).`,
      6,
      { areas: cells.map((c) => round1(polygonArea(c.poly) / 100)).join(' ') },
    );
  },
};
