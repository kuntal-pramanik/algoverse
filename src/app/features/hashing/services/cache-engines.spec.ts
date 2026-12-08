import { TestBed } from '@angular/core/testing';
import { seededRandom } from '../../../shared/random/seeded-random';
import { BLOOM_CODE, BLOOM_PROBES, BloomEngine, fpRate, positions } from './bloom-engine';
import { LRU_CODE, LruEngine, ReferenceLru } from './lru-engine';

describe('LruEngine', () => {
  let engine: LruEngine;
  beforeEach(() => (engine = TestBed.inject(LruEngine)));

  it('matches a reference LRU over a random workload', () => {
    const rand = seededRandom(9);
    for (const capacity of [1, 2, 3, 5]) {
      let m = engine.create(capacity);
      const ref = new ReferenceLru(capacity);
      for (let step = 0; step < 200; step++) {
        const key = Math.floor(rand() * 7);
        if (rand() < 0.5) {
          const r = engine.get(m, key);
          expect(r.value).toBe(ref.get(key));
          m = r.model;
        } else {
          const v = Math.floor(rand() * 100);
          m = engine.put(m, key, v).model;
          ref.put(key, v);
        }
        expect(m.entries.map((e) => e.key)).toEqual(ref.keys());
      }
    }
  });

  it('evicts the least recently used key and counts hits/misses', () => {
    let m = engine.create(2, [
      [1, 10],
      [2, 20],
    ]);
    m = engine.get(m, 1).model;
    const r = engine.put(m, 3, 30);
    expect(r.evicted).toBe(2);
    expect(r.model.entries.map((e) => e.key)).toEqual([3, 1]);
    const miss = engine.get(r.model, 2);
    expect(miss.value).toBe(-1);
    expect(miss.model.misses).toBe(1);
    expect(miss.model.hits).toBe(1);
  });

  it('frames are valid', () => {
    const r = engine.put(engine.create(1, [[1, 1]]), 2, 2);
    expect(r.frames[0].note).toContain('Goal');
    for (const f of r.frames) {
      expect(f.line ?? -1).toBeLessThan(LRU_CODE.put.length);
      expect(new Set(f.state.nodes.map((n) => n.id)).size).toBe(f.state.nodes.length);
    }
  });
});

describe('BloomEngine', () => {
  let engine: BloomEngine;
  beforeEach(() => (engine = TestBed.inject(BloomEngine)));

  it('never gives a false negative', () => {
    for (const [m, k] of [
      [8, 1],
      [20, 3],
      [48, 5],
    ]) {
      let model = engine.create(m, k);
      const added = BLOOM_PROBES.slice(0, 15);
      for (const w of added) model = engine.insert(model, w).model;
      for (const w of added) expect(engine.query(model, w).verdict).toBe('maybe');
    }
  });

  it('answers "definitely not" only when a bit is 0, and finds genuine false positives', () => {
    const model = engine.create(10, 2, ['cat', 'dog', 'owl', 'fox', 'bee', 'ant']);
    for (const w of BLOOM_PROBES) {
      const r = engine.query(model, w);
      const allSet = positions(w, 10, 2).every((g) => model.bits[g] === 1);
      expect(r.verdict === 'absent').toBe(!allSet);
    }
    const fp = engine.findFalsePositive(model);
    if (fp) {
      expect(model.items).not.toContain(fp);
      expect(engine.query(model, fp).verdict).toBe('false-positive');
    }
  });

  it('computes the false-positive estimate and valid frames', () => {
    expect(fpRate(20, 3, 0)).toBe(0);
    expect(fpRate(20, 3, 5)).toBeCloseTo(Math.pow(1 - Math.exp(-0.75), 3), 6);
    const r = engine.insert(engine.create(20, 3), 'cat');
    expect(r.model.bits.reduce((s, b) => s + b, 0)).toBeLessThanOrEqual(3);
    for (const f of r.frames) expect(f.line ?? -1).toBeLessThan(BLOOM_CODE.insert.length);
  });
});
