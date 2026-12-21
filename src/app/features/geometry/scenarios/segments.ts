import { InputError } from '../../../shared/input/parse';

export interface Pt {
  readonly x: number;
  readonly y: number;
}
export interface Seg {
  readonly id: string;
  readonly a: Pt;
  readonly b: Pt;
}

/** Reads `10,20 60,80` points (0–100). */
export function parsePoints(text: string | undefined, min: number, max: number): Pt[] {
  const parts = (text ?? '').split(/[\s;]+/).filter(Boolean);
  if (parts.length < min)
    throw new InputError(`Enter at least ${min} points as x,y – e.g. 10,20 60,80.`);
  if (parts.length > max) throw new InputError(`Please use at most ${max} points.`);
  return parts.map((p) => {
    const m = /^(\d{1,3}),(\d{1,3})$/.exec(p);
    if (!m) throw new InputError(`"${p}" is not a point. Write x,y without spaces, e.g. 10,20.`);
    const pt = { x: Number(m[1]), y: Number(m[2]) };
    if (pt.x > 100 || pt.y > 100)
      throw new InputError(`Keep coordinates between 0 and 100 (${p}).`);
    return pt;
  });
}

/** > 0: left turn (counter-clockwise), < 0: right turn, 0: on one line. */
export const orient = (a: Pt, b: Pt, c: Pt): number =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

const within = (a: Pt, b: Pt, p: Pt): boolean =>
  Math.min(a.x, b.x) <= p.x &&
  p.x <= Math.max(a.x, b.x) &&
  Math.min(a.y, b.y) <= p.y &&
  p.y <= Math.max(a.y, b.y);

/** Exact test (integer coordinates), touching counts as intersecting. */
export function intersects(s: Seg, t: Seg): boolean {
  const d = [
    orient(s.a, s.b, t.a),
    orient(s.a, s.b, t.b),
    orient(t.a, t.b, s.a),
    orient(t.a, t.b, s.b),
  ].map(Math.sign);
  if (d[0] * d[1] < 0 && d[2] * d[3] < 0) return true;
  return (
    (d[0] === 0 && within(s.a, s.b, t.a)) ||
    (d[1] === 0 && within(s.a, s.b, t.b)) ||
    (d[2] === 0 && within(t.a, t.b, s.a)) ||
    (d[3] === 0 && within(t.a, t.b, s.b))
  );
}

/** Crossing point of the two supporting lines, or null when they are parallel. */
export function crossing(s: Seg, t: Seg): Pt | null {
  const r = { x: s.b.x - s.a.x, y: s.b.y - s.a.y };
  const q = { x: t.b.x - t.a.x, y: t.b.y - t.a.y };
  const den = r.x * q.y - r.y * q.x;
  if (den === 0) return null;
  const u = ((t.a.x - s.a.x) * q.y - (t.a.y - s.a.y) * q.x) / den;
  return { x: s.a.x + u * r.x, y: s.a.y + u * r.y };
}

export const round1 = (x: number): number => Math.round(x * 10) / 10;
