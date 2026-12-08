import { Injectable } from '@angular/core';
import { AlgorithmInfo, Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  GeoAlgorithm,
  GeoSegment,
  GeoState,
  MAX_POINTS,
  PLANE_MAX,
  PLANE_MIN,
  Point,
} from '../models/geometry';

type Vars = Record<string, VarValue>;

const INFO: Record<GeoAlgorithm, AlgorithmInfo> = {
  graham: {
    id: 'graham',
    name: 'Graham Scan',
    pseudocode: [
      'p0 ← lowest point (leftmost on ties)',
      'sort the others by polar angle around p0',
      'stack ← [p0, first point]',
      'for each next point p in angle order',
      '  while |stack| ≥ 2 and cross(second-top, top, p) ≤ 0',
      '    pop              ▸ right turn or straight: top is not on the hull',
      '  push p             ▸ left turn',
      'stack = hull in counter-clockwise order',
    ],
  },
  jarvis: {
    id: 'jarvis',
    name: 'Jarvis March (Gift Wrapping)',
    pseudocode: [
      'start ← leftmost point; current ← start',
      'repeat',
      '  candidate ← any other point',
      '  for each point q',
      '    if q is to the right of current → candidate (cross < 0)',
      '      candidate ← q   ▸ wrap tighter',
      '  add candidate to the hull; current ← candidate',
      'until current = start',
    ],
  },
  closest: {
    id: 'closest',
    name: 'Closest Pair (Divide & Conquer)',
    pseudocode: [
      'sort points by x',
      'closest(P): if |P| ≤ 3: compare every pair',
      '  split P at the median x into L and R',
      '  d ← min(closest(L), closest(R))',
      '  strip ← points with |x − midX| < d, sorted by y',
      '  for each strip point, compare with next ones while Δy < d',
      '    keep the pair if its distance < d',
      'return the best pair',
    ],
  },
};

const INTRO: Record<GeoAlgorithm, string> = {
  graham:
    'Goal: find the convex hull – the smallest convex fence around all points, like a rubber band snapped around nails. Graham scan sorts the points by angle around the lowest one and walks around them, throwing away any point where the fence would turn right (inwards).',
  jarvis:
    'Goal: find the convex hull – the smallest convex fence around all points. Jarvis march "wraps a gift": from the leftmost point it repeatedly picks the point that is furthest clockwise, so every other point stays on the left of the fence.',
  closest:
    'Goal: find the two points that are closest to each other. Checking every pair costs O(n²); divide and conquer splits the points into left and right halves, solves each half, and only checks a narrow strip around the dividing line.',
};

/** cross(a, b, c) > 0 ⇔ a → b → c turns left (counter-clockwise). */
export const cross = (a: Point, b: Point, c: Point): number =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const f2 = (n: number): string => (Number.isFinite(n) ? n.toFixed(2) : '∞');
const crossText = (a: Point, b: Point, c: Point): string =>
  `(${b.x}−${a.x})·(${c.y}−${a.y}) − (${b.y}−${a.y})·(${c.x}−${a.x}) = ${cross(a, b, c)}`;

export type ParsedPoints =
  { ok: true; points: Point[]; note?: string } | { ok: false; error: string };

class GeoTracer {
  readonly rec = new FrameRecorder<GeoState>();
  readonly point = new Map<string, VisualState>();
  readonly label = new Map<string, string>();
  segments: GeoSegment[] = [];
  divideX: number | undefined;
  strip: { x1: number; x2: number } | undefined;
  list: { label: string; items: string[] } = { label: '', items: [] };
  result: string | undefined;
  private hotPoints: [string, VisualState][] = [];
  private hotSegments: GeoSegment[] = [];

  hot(points: [string, VisualState][], segments: GeoSegment[] = []): void {
    this.hotPoints = points;
    this.hotSegments = segments;
  }

  snap(note: string, line: number, vars: Vars = {}): void {
    const points: Record<string, VisualState> = Object.fromEntries(this.point);
    for (const [k, v] of this.hotPoints) points[k] = v;
    this.rec.add({
      state: {
        points,
        labels: Object.fromEntries(this.label),
        segments: [...this.segments, ...this.hotSegments],
        divideX: this.divideX,
        strip: this.strip,
        list: { label: this.list.label, items: [...this.list.items] },
        result: this.result,
      },
      note,
      line,
      vars,
    });
    this.hotPoints = [];
    this.hotSegments = [];
  }
}

/** Pure frame generators for the computational geometry visualizers. */
@Injectable({ providedIn: 'root' })
export class GeometryEngine {
  info(id: GeoAlgorithm): AlgorithmInfo {
    return INFO[id];
  }

  /** Parses "x,y x,y …" (or "(x, y); (x, y)") into points on the 0–100 plane. */
  parse(text: string, min = 2): ParsedPoints {
    const pairs = [...text.matchAll(/(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/g)];
    const leftover = text
      .replace(/(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/g, '')
      .replace(/[\s,;()[\]]/g, '');
    if (leftover.length)
      return {
        ok: false,
        error: `Could not read "${leftover.slice(0, 12)}". Write points as x,y pairs, e.g. 10,20  35,80  60,15`,
      };
    if (pairs.length < min)
      return {
        ok: false,
        error: `Enter at least ${min} points as x,y pairs, e.g. 10,20  35,80  60,15`,
      };
    if (pairs.length > MAX_POINTS)
      return {
        ok: false,
        error: `Keep it to ${MAX_POINTS} points or fewer so the picture stays readable.`,
      };
    const seen = new Set<string>();
    const points: Point[] = [];
    let dupes = 0;
    for (const m of pairs) {
      const x = Math.round(Number(m[1]));
      const y = Math.round(Number(m[2]));
      if (x < PLANE_MIN || x > PLANE_MAX || y < PLANE_MIN || y > PLANE_MAX) {
        return {
          ok: false,
          error: `Point (${m[1]}, ${m[2]}) is off the plane – use coordinates between ${PLANE_MIN} and ${PLANE_MAX}.`,
        };
      }
      const key = `${x},${y}`;
      if (seen.has(key)) {
        dupes++;
        continue;
      }
      seen.add(key);
      points.push({ id: `P${points.length + 1}`, x, y });
    }
    if (points.length < min)
      return {
        ok: false,
        error: `After removing duplicates only ${points.length} point(s) remain – need at least ${min}.`,
      };
    return {
      ok: true,
      points,
      note: dupes ? `${dupes} duplicate point${dupes === 1 ? '' : 's'} removed.` : undefined,
    };
  }

  format(points: readonly Point[]): string {
    return points.map((p) => `${p.x},${p.y}`).join('  ');
  }

  generate(id: GeoAlgorithm, points: readonly Point[]): Frame<GeoState>[] {
    const t = new GeoTracer();
    t.snap(`${INTRO[id]} (n = ${points.length})`, -1, { n: points.length });
    if (id === 'closest') this.closestPair(t, points);
    else if (id === 'graham') this.graham(t, points);
    else this.jarvis(t, points);
    return t.rec.frames();
  }

  // ── Graham scan ─────────────────────────────────────────────────

  private graham(t: GeoTracer, pts: readonly Point[]): Point[] {
    if (pts.length < 3) {
      t.result = 'Need at least 3 points for a hull';
      t.snap('A hull needs at least three points.', 7);
      return [...pts];
    }
    const p0 = [...pts].sort((a, b) => a.y - b.y || a.x - b.x)[0];
    t.point.set(p0.id, 'pivot');
    t.label.set(p0.id, 'p0');
    t.snap(
      `p0 = ${p0.id} (${p0.x}, ${p0.y}) is the lowest point, so it is certainly on the hull. Every other point lies above it.`,
      0,
      { p0: p0.id },
    );
    const rest = pts
      .filter((p) => p !== p0)
      .map((p) => ({ p, a: Math.atan2(p.y - p0.y, p.x - p0.x), d: dist(p0, p) }))
      .sort((a, b) => a.a - b.a || a.d - b.d)
      .map((x) => x.p);
    rest.forEach((p, i) => t.label.set(p.id, `#${i + 1}`));
    t.list = { label: 'Angle order', items: rest.map((p) => p.id) };
    t.snap(
      `Sort the other ${rest.length} points by the angle they make with p0, measured from the positive x-axis (labels #1…#${rest.length}). Walking in this order sweeps around p0 counter-clockwise.`,
      1,
      { first: rest[0].id, last: rest.at(-1)!.id },
    );
    const stack: Point[] = [p0, rest[0]];
    const chain = () => {
      t.segments = stack.slice(1).map((p, i) => ({
        id: `s${stack[i].id}-${p.id}`,
        a: stack[i].id,
        b: p.id,
        state: 'path' as VisualState,
      }));
      t.list = { label: 'Stack (bottom → top)', items: stack.map((p) => p.id) };
      stack.forEach((p) => t.point.set(p.id, p === p0 ? 'pivot' : 'active'));
    };
    chain();
    t.snap(`Start the stack with p0 and the first point in angle order, ${rest[0].id}.`, 2, {
      stack: stack.length,
    });
    for (let i = 1; i < rest.length; i++) {
      const p = rest[i];
      t.hot(
        [[p.id, 'compare']],
        [{ id: 'cand', a: stack.at(-1)!.id, b: p.id, state: 'compare', dashed: true }],
      );
      t.snap(`Next point in angle order: ${p.id} (${p.x}, ${p.y}).`, 3, { p: p.id });
      while (stack.length >= 2) {
        const a = stack.at(-2)!;
        const b = stack.at(-1)!;
        const c = cross(a, b, p);
        const seg: GeoSegment[] = [
          { id: 'turn1', a: a.id, b: b.id, state: 'compare' },
          { id: 'turn2', a: b.id, b: p.id, state: 'compare', dashed: true },
        ];
        if (c > 0) {
          t.hot(
            [
              [p.id, 'compare'],
              [b.id, 'compare'],
            ],
            seg,
          );
          t.snap(
            `cross(${a.id}, ${b.id}, ${p.id}) = ${crossText(a, b, p)} > 0 → going ${a.id} → ${b.id} → ${p.id} turns LEFT, so ${b.id} can stay on the fence.`,
            4,
            { a: a.id, b: b.id, p: p.id, cross: c, turn: 'left' },
          );
          break;
        }
        t.hot(
          [
            [b.id, 'removed'],
            [p.id, 'compare'],
          ],
          seg.map((x) => ({ ...x, state: 'removed' as VisualState })),
        );
        t.snap(
          `cross(${a.id}, ${b.id}, ${p.id}) = ${crossText(a, b, p)} ${c === 0 ? '= 0 → the three points are in a straight line' : '< 0 → a RIGHT turn'}, so ${b.id} would dent the fence inwards. Pop ${b.id}.`,
          5,
          { a: a.id, b: b.id, p: p.id, cross: c, turn: c === 0 ? 'straight' : 'right' },
        );
        stack.pop();
        t.point.set(b.id, 'muted');
        chain();
      }
      stack.push(p);
      chain();
      t.snap(`Push ${p.id}. Stack: ${stack.map((x) => x.id).join(', ')}.`, 6, {
        stack: stack.length,
      });
    }
    return this.finishHull(t, pts, stack, 7);
  }

  // ── Jarvis march ────────────────────────────────────────────────

  private jarvis(t: GeoTracer, pts: readonly Point[]): Point[] {
    if (pts.length < 3) {
      t.result = 'Need at least 3 points for a hull';
      t.snap('A hull needs at least three points.', 7);
      return [...pts];
    }
    const start = [...pts].sort((a, b) => a.x - b.x || a.y - b.y)[0];
    const hull: Point[] = [start];
    t.point.set(start.id, 'pivot');
    t.label.set(start.id, 'h1');
    t.list = { label: 'Hull so far', items: [start.id] };
    t.snap(
      `Start at the leftmost point ${start.id} (${start.x}, ${start.y}) – nothing lies further left, so it must be on the hull.`,
      0,
      { start: start.id },
    );
    let cur = start;
    for (let guard = 0; guard <= pts.length; guard++) {
      let cand = pts.find((p) => p !== cur)!;
      t.hot(
        [
          [cur.id, 'active'],
          [cand.id, 'compare'],
        ],
        [{ id: 'cand', a: cur.id, b: cand.id, state: 'compare', dashed: true }],
      );
      t.snap(`From ${cur.id}, take ${cand.id} as the first candidate for the next hull point.`, 2, {
        current: cur.id,
        candidate: cand.id,
      });
      for (const q of pts) {
        if (q === cur || q === cand) continue;
        const c = cross(cur, cand, q);
        const farther = c === 0 && dist(cur, q) > dist(cur, cand);
        const take = c < 0 || farther;
        t.hot(
          [
            [cur.id, 'active'],
            [cand.id, 'compare'],
            [q.id, take ? 'swap' : 'visited'],
          ],
          [
            { id: 'cand', a: cur.id, b: cand.id, state: 'compare', dashed: true },
            { id: 'probe', a: cur.id, b: q.id, state: take ? 'swap' : 'muted', dashed: true },
          ],
        );
        t.snap(
          take
            ? c < 0
              ? `cross(${cur.id}, ${cand.id}, ${q.id}) = ${crossText(cur, cand, q)} < 0 → ${q.id} is to the RIGHT of ${cur.id} → ${cand.id}, so the fence must swing further out: candidate ← ${q.id}.`
              : `cross = 0 → ${q.id} is on the same line but farther away than ${cand.id}: take the farther point, candidate ← ${q.id}.`
            : `cross(${cur.id}, ${cand.id}, ${q.id}) = ${crossText(cur, cand, q)} ${c > 0 ? '> 0' : '= 0'} → ${q.id} is ${c > 0 ? 'on the left' : 'on the line but closer'} – ${cand.id} stays the candidate.`,
          take ? 5 : 4,
          { current: cur.id, candidate: take ? q.id : cand.id, q: q.id, cross: c },
        );
        if (take) cand = q;
      }
      if (cand === start) {
        t.segments = [
          ...t.segments,
          { id: `h${cur.id}-${start.id}`, a: cur.id, b: start.id, state: 'path' },
        ];
        t.snap(`The best candidate is the start point ${start.id} – the fence is closed.`, 7, {
          current: cur.id,
        });
        break;
      }
      hull.push(cand);
      t.segments = [
        ...t.segments,
        { id: `h${cur.id}-${cand.id}`, a: cur.id, b: cand.id, state: 'path' },
      ];
      t.point.set(cand.id, 'active');
      t.label.set(cand.id, `h${hull.length}`);
      t.list = { label: 'Hull so far', items: hull.map((p) => p.id) };
      t.snap(
        `Every point is now on the left of ${cur.id} → ${cand.id}, so ${cand.id} is the next hull point (h${hull.length}).`,
        6,
        { added: cand.id, hull: hull.length },
      );
      cur = cand;
    }
    return this.finishHull(t, pts, hull, 7);
  }

  private finishHull(t: GeoTracer, pts: readonly Point[], hull: Point[], line: number): Point[] {
    const ids = new Set(hull.map((p) => p.id));
    t.segments = hull.map((p, i) => {
      const q = hull[(i + 1) % hull.length];
      return { id: `h${p.id}-${q.id}`, a: p.id, b: q.id, state: 'found' as VisualState };
    });
    for (const p of pts) t.point.set(p.id, ids.has(p.id) ? 'found' : 'muted');
    t.label.clear();
    hull.forEach((p, i) => t.label.set(p.id, `h${i + 1}`));
    t.list = { label: 'Hull (counter-clockwise)', items: hull.map((p) => p.id) };
    t.result = `Hull has ${hull.length} of ${pts.length} points: ${hull.map((p) => p.id).join(' → ')}`;
    t.snap(
      `Done – the hull is ${hull.map((p) => p.id).join(' → ')} → back to ${hull[0].id}. The other ${pts.length - hull.length} points are inside the fence.`,
      line,
      { hull: hull.length, inside: pts.length - hull.length },
    );
    return hull;
  }

  // ── Closest pair ───────────────────────────────────────────────

  private closestPair(
    t: GeoTracer,
    pts: readonly Point[],
  ): { d: number; a: Point; b: Point } | null {
    if (pts.length < 2) {
      t.result = 'Need at least 2 points';
      t.snap('There is no pair with fewer than two points.', 7);
      return null;
    }
    const P = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
    P.forEach((p, i) => t.label.set(p.id, `x#${i + 1}`));
    t.list = { label: 'Sorted by x', items: P.map((p) => p.id) };
    t.snap(
      'Sort the points from left to right (labels x#1…). Each split can now just cut the list in half.',
      0,
      { n: P.length },
    );
    let best: { d: number; a: Point; b: Point } = { d: Infinity, a: P[0], b: P[1] };
    let comparisons = 0;
    const bestSeg = (): GeoSegment[] =>
      Number.isFinite(best.d) ? [{ id: 'best', a: best.a.id, b: best.b.id, state: 'found' }] : [];
    const focus = (lo: number, hi: number) => {
      t.point.clear();
      P.forEach((p, i) => t.point.set(p.id, i >= lo && i <= hi ? 'default' : 'muted'));
    };
    const consider = (a: Point, b: Point, line: number, ctx: Vars, why: string) => {
      comparisons++;
      const d = dist(a, b);
      const better = d < best.d;
      t.hot(
        [
          [a.id, 'compare'],
          [b.id, 'compare'],
        ],
        [{ id: 'probe', a: a.id, b: b.id, state: better ? 'swap' : 'compare', dashed: !better }],
      );
      t.snap(
        `${why}dist(${a.id}, ${b.id}) = √((${a.x}−${b.x})² + (${a.y}−${b.y})²) = √(${(a.x - b.x) ** 2} + ${(a.y - b.y) ** 2}) = ${f2(d)}${better ? ` < best ${f2(best.d)} → new closest pair!` : ` ≥ best ${f2(best.d)} → keep the old pair.`}`,
        line,
        {
          ...ctx,
          pair: `${a.id}–${b.id}`,
          dist: f2(d),
          best: f2(Math.min(d, best.d)),
          comparisons,
        },
      );
      if (better) best = { d, a, b };
      t.segments = bestSeg();
    };
    const rec = (lo: number, hi: number): void => {
      if (t.rec.truncated) return;
      const n = hi - lo + 1;
      focus(lo, hi);
      t.divideX = undefined;
      t.strip = undefined;
      if (n <= 3) {
        t.snap(
          `Only ${n} points in this part (${P.slice(lo, hi + 1)
            .map((p) => p.id)
            .join(', ')}) – small enough to compare every pair directly.`,
          1,
          { size: n },
        );
        for (let i = lo; i <= hi; i++)
          for (let j = i + 1; j <= hi; j++) consider(P[i], P[j], 1, { size: n }, '');
        return;
      }
      const mid = (lo + hi) >> 1;
      const midX = P[mid].x;
      t.divideX = midX;
      t.snap(
        `Split these ${n} points at x = ${midX}: left half ${P.slice(lo, mid + 1)
          .map((p) => p.id)
          .join(', ')} | right half ${P.slice(mid + 1, hi + 1)
          .map((p) => p.id)
          .join(', ')}.`,
        2,
        { size: n, midX },
      );
      rec(lo, mid);
      rec(mid + 1, hi);
      if (t.rec.truncated) return;
      focus(lo, hi);
      const d = best.d;
      t.divideX = midX;
      t.strip = { x1: Math.max(PLANE_MIN, midX - d), x2: Math.min(PLANE_MAX, midX + d) };
      const strip = P.slice(lo, hi + 1)
        .filter((p) => Math.abs(p.x - midX) < d)
        .sort((a, b) => a.y - b.y);
      strip.forEach((p) => t.point.set(p.id, 'frontier'));
      t.list = { label: 'Strip (sorted by y)', items: strip.map((p) => p.id) };
      t.snap(
        `Both halves are solved: best so far d = ${f2(d)}. A closer pair would have to cross the line, so only points within d of x = ${midX} matter: x in (${f2(midX - d)}, ${f2(midX + d)}) → ${strip.length} point${strip.length === 1 ? '' : 's'} in the strip.`,
        4,
        { midX, d: f2(d), strip: strip.length },
      );
      for (let i = 0; i < strip.length; i++) {
        for (let j = i + 1; j < strip.length && strip[j].y - strip[i].y < best.d; j++) {
          consider(
            strip[i],
            strip[j],
            6,
            { midX, Δy: strip[j].y - strip[i].y },
            `In the strip, Δy = ${strip[j].y} − ${strip[i].y} = ${strip[j].y - strip[i].y} < d, so check: `,
          );
        }
      }
      t.snap(`Strip checked – best distance for this part is ${f2(best.d)}.`, 5, {
        best: f2(best.d),
      });
    };
    rec(0, P.length - 1);
    t.point.clear();
    P.forEach((p) => t.point.set(p.id, p === best.a || p === best.b ? 'found' : 'muted'));
    t.divideX = undefined;
    t.strip = undefined;
    t.segments = bestSeg();
    const brute = (P.length * (P.length - 1)) / 2;
    t.result = `Closest pair ${best.a.id}–${best.b.id}, distance ${f2(best.d)}`;
    t.snap(
      `${t.rec.truncated ? '(Animation shortened.) ' : ''}Closest pair: ${best.a.id} (${best.a.x}, ${best.a.y}) and ${best.b.id} (${best.b.x}, ${best.b.y}), distance ${f2(best.d)}. Only ${comparisons} distance checks instead of ${brute} for every pair.`,
      7,
      { comparisons, allPairs: brute, best: f2(best.d) },
    );
    return best;
  }
}
