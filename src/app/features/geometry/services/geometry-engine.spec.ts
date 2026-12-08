import { TestBed } from '@angular/core/testing';
import { POINT_PRESETS } from '../../../data/mocks/geometry';
import { seededRandom, randomInt } from '../../../shared/random/seeded-random';
import { Point } from '../models/geometry';
import { GeometryEngine, cross, dist } from './geometry-engine';

const toPoints = (pairs: readonly (readonly [number, number])[]): Point[] =>
  pairs.map(([x, y], i) => ({ id: `P${i + 1}`, x, y }));

/** Reference hull vertices (Andrew's monotone chain, collinear points excluded). */
function referenceHull(pts: Point[]): Set<string> {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return new Set(p.map((x) => x.id));
  const half = (list: Point[]) => {
    const h: Point[] = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return new Set([...half(p), ...half([...p].reverse())].map((x) => x.id));
}

function bruteClosest(pts: Point[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) best = Math.min(best, dist(pts[i], pts[j]));
  return best;
}

const randomPoints = (seed: number, n: number): Point[] => {
  const r = seededRandom(seed);
  const seen = new Set<string>();
  const out: Point[] = [];
  while (out.length < n) {
    const x = randomInt(r, 0, 100);
    const y = randomInt(r, 0, 100);
    if (seen.has(`${x},${y}`)) continue;
    seen.add(`${x},${y}`);
    out.push({ id: `P${out.length + 1}`, x, y });
  }
  return out;
};

describe('GeometryEngine', () => {
  let engine: GeometryEngine;
  beforeEach(() => (engine = TestBed.inject(GeometryEngine)));

  const hullOf = (mode: 'graham' | 'jarvis', pts: Point[]) => {
    const last = engine.generate(mode, pts).at(-1)!.state;
    return new Set(last.list.items);
  };

  it('Graham scan and Jarvis march match a reference hull', () => {
    const sets = [
      ...POINT_PRESETS.map((p) => toPoints(p.points)),
      ...[1, 2, 3, 4, 5].map((s) => randomPoints(s, 25)),
    ];
    for (const pts of sets) {
      const ref = referenceHull(pts);
      expect(hullOf('graham', pts)).toEqual(ref);
      expect(hullOf('jarvis', pts)).toEqual(ref);
    }
  });

  it('closest pair matches the O(n²) brute force', () => {
    const sets = [
      ...POINT_PRESETS.map((p) => toPoints(p.points)),
      ...[7, 8, 9].map((s) => randomPoints(s, 30)),
    ];
    for (const pts of sets) {
      const result = engine.generate('closest', pts).at(-1)!.state.result!;
      expect(result).toContain(`distance ${bruteClosest(pts).toFixed(2)}`);
    }
  });

  it('frames start with a goal, stay within the pseudocode and end with a result', () => {
    const pts = toPoints(POINT_PRESETS[0].points);
    for (const id of ['graham', 'jarvis', 'closest'] as const) {
      const frames = engine.generate(id, pts);
      expect(frames[0].note).toMatch(/^Goal/);
      expect(frames.at(-1)!.state.result).toBeTruthy();
      const lines = engine.info(id).pseudocode.length;
      for (const f of frames) {
        expect(f.note.length).toBeGreaterThan(10);
        expect(f.line ?? -1).toBeLessThan(lines);
      }
    }
  });

  it('shows the cross product arithmetic in Graham scan', () => {
    const notes = engine.generate('graham', toPoints(POINT_PRESETS[0].points)).map((f) => f.note);
    expect(notes.some((n) => /cross\(.+\) = \(.+\) − \(.+\) = -?\d+ [<>=]/.test(n))).toBe(true);
    expect(notes.some((n) => n.includes('Pop'))).toBe(true);
  });

  it('parses user points and reports problems clearly', () => {
    const ok = engine.parse('10,20  (35, 80); 60,15 10,20');
    expect(ok.ok && ok.points.length).toBe(3);
    expect(ok.ok && ok.note).toMatch(/duplicate/);
    const off = engine.parse('10,20 30,140 50,50');
    expect(!off.ok && off.error).toMatch(/off the plane/);
    const few = engine.parse('10,20 30,40', 3);
    expect(!few.ok && few.error).toMatch(/at least 3/);
    const junk = engine.parse('10,20 abc 30,40');
    expect(!junk.ok && junk.error).toMatch(/Could not read/);
  });
});
