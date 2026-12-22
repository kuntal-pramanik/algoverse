import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { PlanePoint, PlaneSegment } from '../../../ui/plane-view/plane-view';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { dist2, fmt } from './numbers';

/** One colour per cluster. */
export const TONES: readonly VisualState[] = [
  'visited',
  'pivot',
  'frontier',
  'path',
  'found',
  'compare',
];
const MAX_ROUNDS = 20;

const CODE = [
  'pick k starting centres (random points, k-means++ or the first k points)',
  'repeat:',
  '  assign: every point joins the centre nearest to it',
  '  update: every centre moves to the mean (average) of its points',
  '  inertia = Σ (distance from each point to its centre)²',
  'until no point changes its cluster',
];

export interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface KMeansResult {
  readonly centres: readonly Pt[];
  readonly cluster: readonly number[];
  /** Inertia after each update. */
  readonly inertia: readonly number[];
  readonly rounds: number;
  readonly stable: boolean;
}

/** Reads `10,20 60,80` points (0–100). */
export function parsePoints(text: string | undefined): Pt[] {
  const parts = (text ?? '').split(/[\s;]+/).filter(Boolean);
  if (parts.length < 2) throw new InputError('Enter at least 2 points as x,y – e.g. 10,20 60,80.');
  if (parts.length > 40) throw new InputError('Please use at most 40 points.');
  return parts.map((p) => {
    const m = /^(\d{1,3}),(\d{1,3})$/.exec(p);
    if (!m) throw new InputError(`"${p}" is not a point. Write x,y without spaces, e.g. 10,20.`);
    const pt = { x: Number(m[1]), y: Number(m[2]) };
    if (pt.x > 100 || pt.y > 100)
      throw new InputError(`Keep coordinates between 0 and 100 (${p}).`);
    return pt;
  });
}

/** Index of the nearest centre (the lowest index wins a tie). */
export function nearest(p: Pt, centres: readonly Pt[]): number {
  let best = 0;
  for (let c = 1; c < centres.length; c++)
    if (dist2(p, centres[c]) < dist2(p, centres[best])) best = c;
  return best;
}

export const inertiaOf = (pts: readonly Pt[], centres: readonly Pt[], cluster: readonly number[]) =>
  pts.reduce((s, p, i) => s + dist2(p, centres[cluster[i]]), 0);

/** Starting centres: indexes of the chosen points, with the D² weights of each k-means++ pick. */
export function startCentres(
  pts: readonly Pt[],
  k: number,
  init: string,
  seed: number,
): { picks: number[]; weights: number[][] } {
  if (init === 'first') return { picks: pts.slice(0, k).map((_, i) => i), weights: [] };
  const rand = seededRandom(seed);
  if (init === 'random') {
    const order = pts.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return { picks: order.slice(0, k), weights: [] };
  }
  const picks = [Math.floor(rand() * pts.length)];
  const weights: number[][] = [];
  while (picks.length < k) {
    const w = pts.map((p) => Math.min(...picks.map((c) => dist2(p, pts[c]))));
    weights.push(w);
    const total = w.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    let pick = w.findIndex((x) => x > 0);
    for (let i = 0; i < w.length; i++) {
      if (w[i] === 0) continue;
      pick = i;
      r -= w[i];
      if (r < 0) break;
    }
    picks.push(pick);
  }
  return { picks, weights };
}

/** The whole run without frames (used by the spec). */
export function kMeans(pts: readonly Pt[], k: number, init: string, seed: number): KMeansResult {
  let centres = startCentres(pts, k, init, seed).picks.map((i) => pts[i]);
  let cluster = pts.map(() => -1);
  const inertia: number[] = [];
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const next = pts.map((p) => nearest(p, centres));
    if (next.every((c, i) => c === cluster[i]))
      return { centres, cluster, inertia, rounds: round - 1, stable: true };
    cluster = next;
    centres = centres.map((c, j) => {
      const mine = pts.filter((_, i) => cluster[i] === j);
      return mine.length
        ? {
            x: mine.reduce((s, p) => s + p.x, 0) / mine.length,
            y: mine.reduce((s, p) => s + p.y, 0) / mine.length,
          }
        : c;
    });
    inertia.push(inertiaOf(pts, centres, cluster));
  }
  return { centres, cluster, inertia, rounds: MAX_ROUNDS, stable: false };
}

const show = (p: Pt) => `(${fmt(p.x, 1)}, ${fmt(p.y, 1)})`;

export const K_MEANS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'k-means',
  legend: [
    { state: 'visited', label: 'Cluster 1 (each cluster has its own colour)' },
    { state: 'pivot', label: 'Cluster 2' },
    { state: 'frontier', label: 'Cluster 3' },
    { state: 'active', label: 'Centre that is moving / point that switched' },
    { state: 'default', label: 'Not assigned yet' },
  ],
  fields: [
    {
      id: 'init',
      label: 'Starting centres',
      kind: 'choice',
      default: 'random',
      options: [
        { id: 'plusplus', label: 'k-means++' },
        { id: 'random', label: 'Random points' },
        { id: 'first', label: 'First k points' },
      ],
    },
    {
      id: 'points',
      label: 'Points x,y (0–100)',
      kind: 'text',
      default:
        '15,20 22,30 10,32 25,15 18,25 70,80 78,72 65,70 75,88 82,80 75,20 85,28 70,30 80,15 88,22',
    },
    { id: 'k', label: 'Number of clusters k', kind: 'number', default: '3', min: 1, max: 6 },
    {
      id: 'seed',
      label: 'Seed for the random choices',
      kind: 'number',
      default: '43',
      min: 1,
      max: 999,
    },
  ],
  examples: [
    {
      label: 'Bad start: two centres in one group',
      values: {
        init: 'first',
        points:
          '15,20 22,30 10,32 25,15 18,25 70,80 78,72 65,70 75,88 82,80 75,20 85,28 70,30 80,15 88,22',
      },
    },
    { label: 'k-means++ start', values: { init: 'plusplus', seed: '4' } },
    { label: 'k = 2 on three groups', values: { k: '2' } },
    {
      label: 'A long stretched group',
      values: { points: '10,50 20,52 30,49 40,51 50,50 60,48 70,51 80,50 90,52', k: '3' },
    },
  ],
  help: 'Points as x,y pairs between 0 and 100, separated by spaces. k-means needs to be told how many groups (k) to look for. "First k points" uses the first points you typed as the starting centres – the bad-start example puts two of them in the same group.',
  code: () => CODE,
  random: (rand, v) => {
    const groups = randomInt(rand, 2, 4);
    const pts: string[] = [];
    for (let g = 0; g < groups; g++) {
      const cx = randomInt(rand, 15, 85);
      const cy = randomInt(rand, 15, 85);
      for (let i = randomInt(rand, 3, 6); i > 0; i--)
        pts.push(
          `${Math.min(100, Math.max(0, cx + randomInt(rand, -12, 12)))},${Math.min(100, Math.max(0, cy + randomInt(rand, -12, 12)))}`,
        );
    }
    return {
      ...v,
      points: pts.join(' '),
      k: String(randomInt(rand, 2, Math.min(5, groups + 1))),
      seed: String(randomInt(rand, 1, 999)),
    };
  },
  run: (v) => {
    const pts = parsePoints(v['points']);
    const k = parseOneInt(v['k'], 'k', 1, 6);
    const seed = parseOneInt(v['seed'], 'the seed', 1, 999);
    const init = v['init'] ?? 'random';
    const distinct = new Set(pts.map((p) => `${p.x},${p.y}`)).size;
    if (k > distinct)
      throw new InputError(`k = ${k} needs at least ${k} different points; there are ${distinct}.`);
    if (init === 'first' && new Set(pts.slice(0, k).map((p) => `${p.x},${p.y}`)).size < k)
      throw new InputError(`The first ${k} points must all be different to serve as centres.`);

    let centres: Pt[] = [];
    let cluster = pts.map(() => -1);
    let moving = new Set<number>();
    let switched = new Set<number>();
    let trails: PlaneSegment[] = [];
    let lines = false;
    let candidates: number[] | null = null;
    const inertia: number[] = [];
    let round = 0;

    const t = new SceneTracer(() => {
      const points: PlanePoint[] = pts.map((p, i) => ({
        id: `p${i}`,
        x: p.x,
        y: p.y,
        state: switched.has(i)
          ? 'active'
          : cluster[i] >= 0
            ? TONES[cluster[i]]
            : candidates?.includes(i)
              ? 'compare'
              : 'default',
      }));
      centres.forEach((c, j) =>
        points.push({
          id: `c${j}`,
          x: c.x,
          y: c.y,
          label: `C${j + 1}`,
          state: moving.has(j) ? 'active' : 'found',
        }),
      );
      const segments: PlaneSegment[] = [...trails];
      if (lines)
        pts.forEach((p, i) => {
          if (cluster[i] < 0) return;
          const c = centres[cluster[i]];
          segments.push({
            id: `l${i}`,
            x1: p.x,
            y1: p.y,
            x2: c.x,
            y2: c.y,
            state: TONES[cluster[i]],
            dashed: true,
          });
        });
      const sizes = centres.map((_, j) => cluster.filter((c) => c === j).length);
      return {
        chips: [
          { label: 'round', value: round },
          { label: 'k', value: k },
          { label: 'points', value: pts.length },
          { label: 'inertia', value: inertia.length ? fmt(inertia[inertia.length - 1], 1) : '–' },
        ],
        panels: [
          { kind: 'plane', label: 'points and centres (C1, C2, …)', points, segments },
          centres.length
            ? cellsPanel(
                'points per cluster',
                centres.map((_, j) => `C${j + 1}: ${sizes[j]}`),
                Object.fromEntries(centres.map((_, j) => [j, TONES[j]])),
              )
            : cellsPanel('points per cluster', ['–']),
          {
            kind: 'bars',
            label: 'inertia after each round (smaller = tighter clusters)',
            height: 120,
            bars: inertia.length
              ? inertia.map((value, i) => ({
                  id: i,
                  value: Math.round(value),
                  caption: `r${i + 1}`,
                  state: i === inertia.length - 1 ? 'active' : undefined,
                }))
              : [{ id: 0, value: 0, caption: '–' }],
          },
        ],
      };
    });

    t.snap(
      `Goal: split ${plural(pts.length, 'point')} into k = ${k} groups so that every point is close to the centre of its group. Nobody tells k-means which point belongs where (that is "unsupervised" learning). It starts with ${k} guessed centres and then repeats two easy steps – join the nearest centre, move each centre to the middle of its points – until nothing changes.`,
      -1,
      { n: pts.length, k },
    );

    const { picks, weights } = startCentres(pts, k, init, seed);
    if (init === 'plusplus') {
      centres = [pts[picks[0]]];
      moving = new Set([0]);
      t.snap(
        `k-means++ start: the first centre C1 is a random point, ${show(pts[picks[0]])}. The next ones are picked far from the centres already chosen, so they tend to land in different groups.`,
        0,
        { C1: show(pts[picks[0]]) },
      );
      for (let j = 1; j < k; j++) {
        const w = weights[j - 1];
        const total = w.reduce((a, b) => a + b, 0);
        const pick = picks[j];
        candidates = w
          .map((x, i) => [x, i] as const)
          .sort((a, b) => b[0] - a[0])
          .slice(0, 3)
          .map(([, i]) => i);
        centres = [...centres, pts[pick]];
        moving = new Set([j]);
        t.snap(
          `Centre C${j + 1}: every point gets the weight D² = (distance to its nearest centre)². Far points are likely: the farthest one, ${show(pts[candidates[0]])}, has D² = ${fmt(w[candidates[0]], 0)} of ${fmt(total, 0)} in total (${fmt((100 * w[candidates[0]]) / total, 1)} %). The random draw picks ${show(pts[pick])} with chance ${fmt((100 * w[pick]) / total, 1)} %.`,
          0,
          { [`C${j + 1}`]: show(pts[pick]), 'D²': fmt(w[pick], 0), 'ΣD²': fmt(total, 0) },
        );
      }
      candidates = null;
    } else {
      centres = picks.map((i) => pts[i]);
      moving = new Set(centres.map((_, j) => j));
      t.snap(
        init === 'first'
          ? `Start: the first ${plural(k, 'point')} you typed become the centres: ${centres.map((c, j) => `C${j + 1} = ${show(c)}`).join(', ')}. If two of them lie in the same group, k-means may never recover – it only ever makes small local improvements.`
          : `Start: ${plural(k, 'random point')} (seed ${seed}) become the centres: ${centres.map((c, j) => `C${j + 1} = ${show(c)}`).join(', ')}. A random start is cheap, but two centres can land in the same group.`,
        0,
        Object.fromEntries(centres.map((c, j) => [`C${j + 1}`, show(c)])),
      );
    }

    let stable = false;
    while (round < MAX_ROUNDS) {
      round++;
      const next = pts.map((p) => nearest(p, centres));
      const changed = next.map((c, i) => (c !== cluster[i] ? i : -1)).filter((i) => i >= 0);
      moving = new Set();
      trails = [];
      if (!changed.length) {
        round--;
        switched = new Set();
        stable = true;
        t.snap(
          `Assign again: every point is still nearest to the same centre, so no point changes its cluster. The centres would not move either – k-means has settled (converged).`,
          5,
          { round, changed: 0 },
        );
        break;
      }
      const first = cluster.every((c) => c < 0);
      cluster = next;
      switched = first ? new Set() : new Set(changed);
      lines = true;
      const ex = changed[0];
      const d = centres.map((c) => Math.sqrt(dist2(pts[ex], c)));
      t.snap(
        first
          ? `Round ${round}, assign: each point measures its distance to all ${plural(k, 'centre')} and joins the nearest. For example ${show(pts[ex])}: ${d.map((x, j) => `C${j + 1} ${fmt(x, 1)}`).join(', ')} → C${cluster[ex] + 1}.`
          : `Round ${round}, assign: the centres moved, so ${plural(changed.length, 'point')} ${changed.length === 1 ? 'is' : 'are'} now nearer to another centre and switch${changed.length === 1 ? 'es' : ''} (shown bright). For example ${show(pts[ex])}: ${d.map((x, j) => `C${j + 1} ${fmt(x, 1)}`).join(', ')} → C${cluster[ex] + 1}.`,
        2,
        { round, switched: changed.length },
      );
      switched = new Set();
      const old = centres;
      const empty: number[] = [];
      centres = centres.map((c, j) => {
        const mine = pts.filter((_, i) => cluster[i] === j);
        if (!mine.length) {
          empty.push(j);
          return c;
        }
        return {
          x: mine.reduce((s, p) => s + p.x, 0) / mine.length,
          y: mine.reduce((s, p) => s + p.y, 0) / mine.length,
        };
      });
      moving = new Set(centres.map((_, j) => j).filter((j) => dist2(old[j], centres[j]) > 0));
      trails = centres
        .map((c, j): PlaneSegment | null =>
          moving.has(j)
            ? { id: `m${j}`, x1: old[j].x, y1: old[j].y, x2: c.x, y2: c.y, state: 'active' }
            : null,
        )
        .filter((s): s is PlaneSegment => s !== null);
      const before = inertiaOf(pts, old, cluster);
      inertia.push(inertiaOf(pts, centres, cluster));
      const j0 = [...moving][0] ?? 0;
      const mine0 = pts.filter((_, i) => cluster[i] === j0);
      t.snap(
        `Round ${round}, update: every centre moves to the average of its points. C${j0 + 1} has ${plural(mine0.length, 'point')}: x = ${mine0.length <= 4 ? `(${mine0.map((p) => p.x).join(' + ')}) / ${mine0.length}` : `sum ${mine0.reduce((s, p) => s + p.x, 0)} / ${mine0.length}`} = ${fmt(centres[j0].x, 1)}, y = ${fmt(centres[j0].y, 1)}. ${moving.size ? `${plural(moving.size, 'centre')} moved` : 'No centre moved'}${empty.length ? `; ${empty.map((j) => `C${j + 1}`).join(', ')} has no points and stays where it is` : ''}. Inertia (sum of squared distances): ${fmt(before, 1)} → ${fmt(inertia[inertia.length - 1], 1)} – the mean is the spot that makes it smallest.`,
        4,
        { round, inertia: fmt(inertia[inertia.length - 1], 1), moved: moving.size },
      );
    }
    moving = new Set();
    trails = [];
    const sizes = centres.map((_, j) => cluster.filter((c) => c === j).length);
    const final = inertia.length ? inertia[inertia.length - 1] : 0;
    return t.finish(
      `${stable ? `Converged after ${plural(round, 'round')}` : `Stopped after ${MAX_ROUNDS} rounds`}: ${centres.map((c, j) => `C${j + 1} ${show(c)} with ${sizes[j]}`).join(', ')}. Final inertia ${fmt(final, 1)}. Inertia never grows from one round to the next, so k-means always stops – but only in a local minimum: a different start can end in a different, sometimes worse split. That is why k-means++ (spread-out starts) or several restarts are used in practice.`,
      5,
      { rounds: round, inertia: fmt(final, 1), stable },
    );
  },
};
