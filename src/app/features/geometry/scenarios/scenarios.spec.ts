import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { LINE_INTERSECTION } from './line-intersection';
import { intersects, parsePoints } from './segments';
import { SWEEP_LINE, parseSegments } from './sweep-line';
import { VORONOI, clipCloser } from './voronoi';

describe('geometry scenarios', () => {
  it('decides crossing, touching, collinear and missing segments', () => {
    const run = (ab: string, cd: string) =>
      LINE_INTERSECTION.run({ ab, cd }).at(-1)!.vars!['intersect'];
    expect(run('10,15 85,80', '15,75 80,20')).toBe(true);
    expect(run('10,10 40,40', '50,80 90,30')).toBe(false);
    expect(run('10,10 90,50', '50,30 50,90')).toBe(true);
    expect(run('10,10 60,60', '40,40 90,90')).toBe(true);
    expect(run('10,10 30,30', '40,40 90,90')).toBe(false);
    expect(run('0,0 10,0', '20,0 20,10')).toBe(false);
    expect(() => run('1,1 1,1', '2,2 3,3')).toThrow(/different end points/);
    expect(() => run('1,1', '2,2 3,3')).toThrow();
  });

  it('sweep line agrees with testing every pair', () => {
    const rand = seededRandom(12);
    const seen = new Set<boolean>();
    for (let round = 0; round < 300; round++) {
      const segments = Array.from({ length: randomInt(rand, 2, 8) }, () => {
        const x = randomInt(rand, 0, 80);
        return `${x},${randomInt(rand, 0, 100)} ${x + randomInt(rand, 1, 20)},${randomInt(rand, 0, 100)}`;
      }).join(';');
      const s = parseSegments(segments);
      const want = s.some((a, i) => s.slice(i + 1).some((b) => intersects(a, b)));
      seen.add(want);
      expect(SWEEP_LINE.run({ segments }).at(-1)!.vars!['intersect'], segments).toBe(want);
    }
    expect(seen.size).toBe(2);
    expect(() => parseSegments('1,1 1,5; 2,2 3,3')).toThrow(/vertical/);
  });

  it('Voronoi cells cover the area and belong to the nearest site', () => {
    const sites = VORONOI.fields[0].default;
    const areas = (VORONOI.run({ sites }).at(-1)!.vars!['areas'] as string).split(' ').map(Number);
    expect(Math.abs(areas.reduce((a, b) => a + b, 0) - 100)).toBeLessThan(0.5);
    const p = parsePoints(sites, 2, 10);
    let cell = clipCloser(
      [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ],
      p[0],
      p[1],
    );
    for (const o of p.slice(2)) cell = clipCloser(cell, p[0], o);
    for (const [x, y] of cell) {
      const d = p.map((q) => Math.hypot(q.x - x, q.y - y));
      expect(d[0]).toBeLessThanOrEqual(Math.min(...d) + 1e-6);
    }
    expect(() => VORONOI.run({ sites: '1,1 1,1' })).toThrow(/same place/);
  });
});
