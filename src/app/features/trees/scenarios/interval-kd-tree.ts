import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { PlanePoint, PlaneSegment } from '../../../ui/plane-view/plane-view';
import { Scene, SceneTracer, plural, treePanel } from '../../../ui/scene-view/scene';

const MAX_INTERVALS = 12;
const MAX_POINTS = 14;

const INTERVAL_CODE = [
  'insert [lo, hi]: walk down by lo, like a BST; on the way max ← max(max, hi)',
  'every node stores max = the largest hi in its subtree',
  'overlaps(node, q): if node is empty return',
  '  left.max ≥ q.lo ? search left : skip it – nothing there reaches q',
  '  [lo, hi] overlaps q when lo ≤ q.hi and q.lo ≤ hi → report it',
  '  lo ≤ q.hi ? search right : skip it – everything there starts after q',
  'answer: every reported interval',
];

const KD_CODE = [
  'build(points, depth): split on x at even depths, on y at odd ones',
  '  the median point becomes the node; smaller ones go left, the rest right',
  'nearest(node, target):',
  '  d ← distance(node, target); if d < best: best ← node',
  '  go first into the side of the split line the target is on',
  '  other side: only if |target − split| < best (the circle crosses the line)',
  'answer: best',
];

// ── interval tree ─────────────────────────────────────────

export interface Interval {
  readonly id: number;
  readonly lo: number;
  readonly hi: number;
}

const showI = (i: { lo: number; hi: number }) => `[${i.lo}, ${i.hi}]`;
export const overlaps = (a: { lo: number; hi: number }, b: { lo: number; hi: number }) =>
  a.lo <= b.hi && b.lo <= a.hi;

function parseInterval(token: string, what: string): { lo: number; hi: number } {
  const m = /^(\d{1,3})\s*-\s*(\d{1,3})$/.exec(token.trim());
  if (!m) throw new InputError(`"${token}" is not an interval (${what}): write it as 5-20.`);
  const [lo, hi] = [Number(m[1]), Number(m[2])];
  if (hi > 100) throw new InputError(`Keep the ${what} between 0 and 100 (found ${hi}).`);
  if (lo > hi) throw new InputError(`"${token}": the start must not be after the end.`);
  return { lo, hi };
}

export function parseIntervals(text: string | undefined): Interval[] {
  const tokens = (text ?? '')
    .replace(/\s*-\s*/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (tokens.length < 2) throw new InputError('Enter at least 2 intervals, e.g. 5-20, 10-30.');
  if (tokens.length > MAX_INTERVALS)
    throw new InputError(
      `Please use at most ${MAX_INTERVALS} intervals so the tree stays readable.`,
    );
  return tokens.map((tok, id) => ({ id, ...parseInterval(tok, 'intervals') }));
}

interface INode {
  readonly iv: Interval;
  max: number;
  left: INode | null;
  right: INode | null;
}

function runInterval(v: FieldValues): Frame<Scene>[] {
  const list = parseIntervals(v['intervals']);
  const q = parseInterval(v['query'] ?? '', 'query');
  let root: INode | null = null;
  const marks = new Map<number, VisualState>();
  const spanMarks = new Map<number, VisualState>();
  const inTree = new Set<number>();
  let showQuery = false;
  let visited = 0;
  const found: Interval[] = [];

  const t = new SceneTracer(() => ({
    chips: [
      { label: 'intervals', value: list.length },
      { label: 'nodes visited', value: visited },
      { label: 'overlaps found', value: found.length },
    ],
    panels: [
      treePanel(
        'interval tree (sorted by start; max = largest end below)',
        root,
        (n) => [n.left, n.right],
        (n) => ({
          id: n.iv.id,
          label: `${n.iv.lo}–${n.iv.hi}`,
          sub: `max ${n.max}`,
          state: marks.get(n.iv.id) ?? 'default',
          shape: 'rect',
          width: 62,
        }),
        { xGap: 70, yGap: 78 },
      ),
      {
        kind: 'spans',
        label: 'intervals on the number line',
        min: 0,
        max: 100,
        spans: [
          ...(showQuery
            ? [
                {
                  id: 'q',
                  label: `query ${q.lo}–${q.hi}`,
                  from: q.lo,
                  to: q.hi,
                  state: 'active' as const,
                },
              ]
            : []),
          ...list
            .filter((i) => inTree.has(i.id))
            .map((i) => ({
              id: `i${i.id}`,
              label: `${i.lo}–${i.hi}`,
              from: i.lo,
              to: i.hi,
              state: spanMarks.get(i.id) ?? 'default',
            })),
        ],
      },
    ],
  }));

  t.snap(
    `Goal: find every interval that overlaps the query ${showI(q)} without checking all ${list.length}. An interval tree is a search tree ordered by the start of each interval. Each node also stores max, the largest end anywhere below it – if that max is smaller than the query's start, the whole subtree ends too early and can be skipped.`,
    -1,
    { intervals: list.length, query: showI(q) },
  );

  for (const iv of list) {
    marks.clear();
    const node: INode = { iv, max: iv.hi, left: null, right: null };
    inTree.add(iv.id);
    spanMarks.clear();
    spanMarks.set(iv.id, 'new');
    if (!root) {
      root = node;
      marks.set(iv.id, 'new');
      t.snap(
        `Insert ${showI(iv)}: the tree is empty, so it becomes the root with max = ${iv.hi}.`,
        0,
        {
          lo: iv.lo,
          hi: iv.hi,
        },
      );
      continue;
    }
    let cur: INode = root;
    const steps: string[] = [];
    for (;;) {
      marks.set(cur.iv.id, 'path');
      const grew = iv.hi > cur.max;
      cur.max = Math.max(cur.max, iv.hi);
      const goLeft = iv.lo < cur.iv.lo;
      steps.push(
        `${iv.lo} ${goLeft ? '<' : '≥'} ${cur.iv.lo} → ${goLeft ? 'left' : 'right'}${grew ? ` (max of ${cur.iv.lo}–${cur.iv.hi} becomes ${cur.max})` : ''}`,
      );
      const next: INode | null = goLeft ? cur.left : cur.right;
      if (!next) {
        if (goLeft) cur.left = node;
        else cur.right = node;
        break;
      }
      cur = next;
    }
    marks.set(iv.id, 'new');
    t.snap(
      `Insert ${showI(iv)}: ${steps.join('; ')}. Every node passed keeps max up to date, because the new interval now lies below it.`,
      0,
      { lo: iv.lo, hi: iv.hi, depth: steps.length },
    );
  }

  marks.clear();
  spanMarks.clear();
  showQuery = true;
  t.snap(
    `Now search for ${showI(q)}. Two intervals overlap when each starts before the other ends: lo ≤ ${q.hi} and ${q.lo} ≤ hi.`,
    2,
    { 'q.lo': q.lo, 'q.hi': q.hi },
  );

  const skip = (n: INode | null) => {
    if (!n) return;
    marks.set(n.iv.id, 'muted');
    spanMarks.set(n.iv.id, 'muted');
    skip(n.left);
    skip(n.right);
  };
  const search = (n: INode | null) => {
    if (!n) return;
    visited++;
    marks.set(n.iv.id, 'active');
    const hit = overlaps(n.iv, q);
    if (n.left) {
      if (n.left.max >= q.lo) {
        t.snap(
          `At ${n.iv.lo}–${n.iv.hi}: the left subtree has max ${n.left.max} ≥ ${q.lo}, so something there may reach the query – search it first.`,
          3,
          { node: `${n.iv.lo}–${n.iv.hi}`, 'left.max': n.left.max },
        );
        marks.set(n.iv.id, 'path');
        search(n.left);
        marks.set(n.iv.id, 'active');
      } else {
        skip(n.left);
        t.snap(
          `At ${n.iv.lo}–${n.iv.hi}: the left subtree has max ${n.left.max} < ${q.lo} – every interval there ends before the query starts. Skip it.`,
          3,
          { node: `${n.iv.lo}–${n.iv.hi}`, 'left.max': n.left.max },
        );
      }
    }
    if (hit) found.push(n.iv);
    marks.set(n.iv.id, hit ? 'found' : 'visited');
    spanMarks.set(n.iv.id, hit ? 'found' : 'visited');
    t.snap(
      hit
        ? `${showI(n.iv)} overlaps: ${n.iv.lo} ≤ ${q.hi} and ${q.lo} ≤ ${n.iv.hi}. Report it.`
        : `${showI(n.iv)} does not overlap: ${n.iv.lo > q.hi ? `it starts at ${n.iv.lo} > ${q.hi}` : `it ends at ${n.iv.hi} < ${q.lo}`}.`,
      4,
      { node: `${n.iv.lo}–${n.iv.hi}`, overlap: hit ? 'yes' : 'no' },
    );
    if (n.right) {
      if (n.iv.lo <= q.hi) {
        t.snap(
          `${n.iv.lo} ≤ ${q.hi}: intervals on the right start at ${n.iv.lo} or later, which can still be inside the query – search the right subtree.`,
          5,
          { lo: n.iv.lo, 'q.hi': q.hi },
        );
        search(n.right);
      } else {
        skip(n.right);
        t.snap(
          `${n.iv.lo} > ${q.hi}: every interval on the right starts even later, after the query ends. Skip the right subtree.`,
          5,
          { lo: n.iv.lo, 'q.hi': q.hi },
        );
      }
    }
  };
  search(root);
  const result = [...found].sort((a, b) => a.lo - b.lo || a.hi - b.hi);
  return t.finish(
    `${found.length ? `${plural(found.length, 'interval')} overlap ${showI(q)}: ${result.map(showI).join(', ')}` : `No interval overlaps ${showI(q)}`}. The search visited ${visited} of ${list.length} nodes; the rest were skipped thanks to max and the start order. In a balanced tree this costs O(log n + k) for k answers.`,
    6,
    { found: result.map((i) => `${i.lo}-${i.hi}`).join(', ') || 'none', visited },
  );
}

// ── k-d tree ──────────────────────────────────────────────

export interface Pt {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

function parsePoint(token: string, what: string): { x: number; y: number } {
  const m = /^\(?(\d{1,3})\s*,\s*(\d{1,3})\)?$/.exec(token.trim());
  if (!m) throw new InputError(`"${token}" is not a point (${what}): write it as x,y, e.g. 30,40.`);
  const [x, y] = [Number(m[1]), Number(m[2])];
  if (x > 100 || y > 100)
    throw new InputError(`Keep the ${what} between 0 and 100 (found ${x},${y}).`);
  return { x, y };
}

export function parsePoints(text: string | undefined): Pt[] {
  const tokens = (text ?? '').split(/[\s;]+/).filter(Boolean);
  if (tokens.length < 2) throw new InputError('Enter at least 2 points, e.g. 30,40 70,10.');
  if (tokens.length > MAX_POINTS)
    throw new InputError(`Please use at most ${MAX_POINTS} points so the tree stays readable.`);
  const pts = tokens.map((tok, id) => ({ id, ...parsePoint(tok, 'points') }));
  const seen = new Set<string>();
  for (const p of pts) {
    const k = `${p.x},${p.y}`;
    if (seen.has(k)) throw new InputError(`The point ${k} appears twice – use every point once.`);
    seen.add(k);
  }
  return pts;
}

interface KNode {
  readonly p: Pt;
  readonly axis: 'x' | 'y';
  readonly left: KNode | null;
  readonly right: KNode | null;
  /** Box of the region this node splits. */
  readonly box: readonly [x1: number, y1: number, x2: number, y2: number];
}

export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const r1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);

function runKd(v: FieldValues): Frame<Scene>[] {
  const pts = parsePoints(v['points']);
  const target = parsePoint(v['target'] ?? '', 'target');
  const marks = new Map<number, VisualState>();
  let root: KNode | null = null;
  const built: KNode[] = [];
  let showTarget = false;
  let best: KNode | null = null;
  let bestD = Infinity;
  let visited = 0;

  const t = new SceneTracer(() => {
    const segments: PlaneSegment[] = built.map((n) => {
      const [x1, y1, x2, y2] = n.box;
      const s = marks.get(n.p.id);
      const state = s === 'active' || s === 'compare' ? s : 'muted';
      return n.axis === 'x'
        ? { id: `s${n.p.id}`, x1: n.p.x, y1, x2: n.p.x, y2, state }
        : { id: `s${n.p.id}`, x1, y1: n.p.y, x2, y2: n.p.y, state };
    });
    if (showTarget && best)
      segments.push({
        id: 'best',
        x1: target.x,
        y1: target.y,
        x2: best.p.x,
        y2: best.p.y,
        state: 'found',
        dashed: true,
      });
    const points: PlanePoint[] = pts.map((p) => ({
      id: `p${p.id}`,
      x: p.x,
      y: p.y,
      label: `${p.x},${p.y}`,
      state: marks.get(p.id) ?? 'default',
    }));
    if (showTarget) points.push({ id: 'target', ...target, label: 'target', state: 'pivot' });
    return {
      chips: [
        { label: 'points', value: pts.length },
        { label: 'distances measured', value: visited },
        { label: 'best so far', value: best ? `${best.p.x},${best.p.y} (${r1(bestD)})` : '–' },
      ],
      panels: [
        { kind: 'plane', label: 'points and split lines', points, segments },
        treePanel(
          'k-d tree (split axis below)',
          root,
          (n) => [n.left, n.right],
          (n) => ({
            id: n.p.id,
            label: `${n.p.x},${n.p.y}`,
            sub: `split ${n.axis}`,
            state: marks.get(n.p.id) ?? 'default',
            shape: 'rect',
            width: 54,
          }),
          { xGap: 62, yGap: 74 },
        ),
      ],
    };
  });

  t.snap(
    `Goal: find the point nearest to the target (${target.x},${target.y}) without measuring all ${pts.length} distances. A k-d tree cuts the plane in half again and again – first with a vertical line (by x), then with horizontal lines (by y), and so on. A search can then skip whole halves that are certainly too far away.`,
    -1,
    { points: pts.length, target: `${target.x},${target.y}` },
  );

  const build = (
    list: Pt[],
    depth: number,
    box: readonly [number, number, number, number],
  ): KNode | null => {
    if (!list.length) return null;
    const axis: 'x' | 'y' = depth % 2 === 0 ? 'x' : 'y';
    const sorted = [...list].sort((a, b) =>
      axis === 'x' ? a.x - b.x || a.y - b.y : a.y - b.y || a.x - b.x,
    );
    const m = Math.floor((sorted.length - 1) / 2);
    const p = sorted[m];
    const at = p[axis];
    const [x1, y1, x2, y2] = box;
    const node = {
      p,
      axis,
      box,
      left: null as KNode | null,
      right: null as KNode | null,
    };
    built.push(node);
    if (!root) root = node;
    marks.clear();
    marks.set(p.id, 'active');
    sorted.slice(0, m).forEach((q) => marks.set(q.id, 'visited'));
    sorted.slice(m + 1).forEach((q) => marks.set(q.id, 'compare'));
    t.snap(
      `Depth ${depth}: split ${plural(sorted.length, 'point')} by ${axis}. Sorted by ${axis}: ${sorted.map((q) => q[axis]).join(', ')}; the median ${p.x},${p.y} (${axis} = ${at}) becomes the node and draws a ${axis === 'x' ? 'vertical' : 'horizontal'} line. ${axis === 'x' ? 'Left' : 'Below'}: ${m}, ${axis === 'x' ? 'right' : 'above'}: ${sorted.length - m - 1}.`,
      depth === 0 ? 0 : 1,
      { depth, axis, median: `${p.x},${p.y}` },
    );
    node.left = build(
      sorted.slice(0, m),
      depth + 1,
      axis === 'x' ? [x1, y1, at, y2] : [x1, y1, x2, at],
    );
    node.right = build(
      sorted.slice(m + 1),
      depth + 1,
      axis === 'x' ? [at, y1, x2, y2] : [x1, at, x2, y2],
    );
    return node;
  };
  build(pts, 0, [0, 0, 100, 100]);

  marks.clear();
  showTarget = true;
  t.snap(
    `Now search for the target (${target.x},${target.y}). Start at the root with best distance ∞; whenever a closer point turns up, the search circle shrinks.`,
    2,
    { target: `${target.x},${target.y}` },
  );

  const skip = (n: KNode | null) => {
    if (!n) return;
    marks.set(n.p.id, 'muted');
    skip(n.left);
    skip(n.right);
  };
  const nearest = (n: KNode | null) => {
    if (!n) return;
    visited++;
    const d = dist(n.p, target);
    const better = d < bestD;
    if (best && better) marks.set(best.p.id, 'visited');
    marks.set(n.p.id, 'active');
    const before = bestD;
    if (better) {
      best = n;
      bestD = d;
    }
    t.snap(
      `Visit ${n.p.x},${n.p.y}: distance √((${n.p.x}−${target.x})² + (${n.p.y}−${target.y})²) = ${r1(d)}. ${better ? `${r1(d)} < ${before === Infinity ? '∞' : r1(before)}: the new best.` : `Not better than ${r1(bestD)}.`}`,
      3,
      { point: `${n.p.x},${n.p.y}`, d: r1(d), best: r1(bestD) },
    );
    marks.set(n.p.id, best === n ? 'found' : 'visited');
    const diff = target[n.axis] - n.p[n.axis];
    const [near, far] = diff < 0 ? [n.left, n.right] : [n.right, n.left];
    const side =
      n.axis === 'x' ? (diff < 0 ? 'left of' : 'right of') : diff < 0 ? 'below' : 'above';
    if (near) {
      t.snap(
        `The target's ${n.axis} = ${target[n.axis]} is ${diff < 0 ? '<' : '≥'} ${n.p[n.axis]}, so it lies ${side} this line: search that side first, where the nearest point most likely is.`,
        4,
        { [`target.${n.axis}`]: target[n.axis], split: n.p[n.axis] },
      );
      nearest(near);
    }
    if (!far) return;
    const gap = Math.abs(diff);
    marks.set(n.p.id, 'compare');
    if (gap < bestD) {
      t.snap(
        `Back at ${n.p.x},${n.p.y}: the line is |${target[n.axis]} − ${n.p[n.axis]}| = ${gap} away, less than the best distance ${r1(bestD)} – a closer point could hide on the other side. Search it too.`,
        5,
        { gap, best: r1(bestD) },
      );
      marks.set(n.p.id, best === n ? 'found' : 'visited');
      nearest(far);
    } else {
      skip(far);
      t.snap(
        `Back at ${n.p.x},${n.p.y}: the line is |${target[n.axis]} − ${n.p[n.axis]}| = ${gap} away, at least the best distance ${r1(bestD)}. Every point beyond it is farther still – skip that whole side.`,
        5,
        { gap, best: r1(bestD) },
      );
      marks.set(n.p.id, best === n ? 'found' : 'visited');
    }
  };
  nearest(root);
  const b = best as KNode | null;
  marks.clear();
  if (b) marks.set(b.p.id, 'found');
  return t.finish(
    `The nearest point to (${target.x},${target.y}) is ${b!.p.x},${b!.p.y} at distance ${r1(bestD)}. The search measured ${visited} of ${pts.length} distances; the other points lay behind lines farther away than the best answer. On n spread-out points a search costs about O(log n).`,
    6,
    { nearest: `${b!.p.x},${b!.p.y}`, distance: r1(bestD), measured: visited },
  );
}

export const INTERVAL_KD_TREE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'interval-kd-tree',
  legend: [
    { state: 'new', label: 'Just inserted' },
    { state: 'path', label: 'Path / waiting' },
    { state: 'active', label: 'Current node' },
    { state: 'found', label: 'Overlap / nearest so far' },
    { state: 'visited', label: 'Checked' },
    { state: 'muted', label: 'Skipped' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Tree',
      kind: 'choice',
      default: 'interval',
      options: [
        { id: 'interval', label: 'Interval tree' },
        { id: 'kd', label: 'k-d tree' },
      ],
    },
    {
      id: 'intervals',
      label: 'Intervals (interval tree)',
      kind: 'text',
      default: '16-21, 8-9, 25-30, 5-8, 15-23, 17-19, 26-26, 0-3, 6-10, 19-20',
    },
    { id: 'query', label: 'Query interval', kind: 'text', default: '22-25' },
    {
      id: 'points',
      label: 'Points x,y in 0–100 (k-d tree)',
      kind: 'text',
      default: '40,70 70,20 20,30 85,60 60,85 10,85 55,40 30,10 90,90 75,45',
    },
    { id: 'target', label: 'Target point', kind: 'text', default: '62,52' },
  ],
  examples: [
    { label: 'k-d tree: nearest point', values: { mode: 'kd' } },
    { label: 'Interval tree: no overlap', values: { mode: 'interval', query: '11-14' } },
    { label: 'k-d tree: target in a corner', values: { mode: 'kd', target: '5,5' } },
  ],
  help: 'Interval tree: write intervals as start-end, separated by commas. k-d tree: write points as x,y separated by spaces; both coordinates 0–100.',
  code: (v) => (v['mode'] === 'kd' ? KD_CODE : INTERVAL_CODE),
  random: (rand, v) => {
    if (v['mode'] === 'kd') {
      const seen = new Set<string>();
      const pts: string[] = [];
      const n = randomInt(rand, 4, 12);
      while (pts.length < n) {
        const p = `${randomInt(rand, 0, 100)},${randomInt(rand, 0, 100)}`;
        if (!seen.has(p)) {
          seen.add(p);
          pts.push(p);
        }
      }
      return {
        ...v,
        points: pts.join(' '),
        target: `${randomInt(rand, 0, 100)},${randomInt(rand, 0, 100)}`,
      };
    }
    const ivs = Array.from({ length: randomInt(rand, 4, 10) }, () => {
      const lo = randomInt(rand, 0, 85);
      return `${lo}-${lo + randomInt(rand, 0, 15)}`;
    });
    const lo = randomInt(rand, 0, 90);
    return { ...v, intervals: ivs.join(', '), query: `${lo}-${lo + randomInt(rand, 0, 10)}` };
  },
  run: (v) => (v['mode'] === 'kd' ? runKd(v) : runInterval(v)),
};
