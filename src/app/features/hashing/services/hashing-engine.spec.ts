import { TestBed } from '@angular/core/testing';
import { HASH_MODES, TOMBSTONE } from '../models/hashing';
import { HashingEngine, MAX_LOAD, isPrime, nextPrime } from './hashing-engine';

describe('HashingEngine', () => {
  let engine: HashingEngine;
  beforeEach(() => (engine = TestBed.inject(HashingEngine)));

  it('prime helpers', () => {
    expect(isPrime(11)).toBe(true);
    expect(isPrime(12)).toBe(false);
    expect(nextPrime(22)).toBe(23);
  });

  for (const mode of HASH_MODES) {
    it(`${mode}: every inserted key can be found, missing keys cannot`, () => {
      const keys = [15, 11, 27, 8, 12, 4, 26, 37, 48, 59, 70, 81, 3];
      let model = engine.empty(mode, 7);
      for (const k of keys) model = engine.insert(model, k).model;
      expect(model.count).toBe(keys.length);
      expect(model.count / model.m).toBeLessThanOrEqual(MAX_LOAD[mode]);
      expect(model.m).toBeGreaterThan(7); // grew via rehash
      for (const k of keys) expect(engine.search(model, k).found).toBe(true);
      expect(engine.search(model, 999).found).toBe(false);
      // duplicates are ignored
      expect(engine.insert(model, 15).model.count).toBe(keys.length);
    });

    it(`${mode}: delete keeps other keys reachable`, () => {
      let model = engine.build(mode, 11, [4, 15, 26]); // all hash to 4
      const res = engine.remove(model, 15);
      model = res.model;
      expect(res.found).toBe(true);
      expect(model.count).toBe(2);
      expect(engine.search(model, 15).found).toBe(false);
      expect(engine.search(model, 26).found).toBe(true);
      if (mode !== 'chaining') expect(model.slots).toContain(TOMBSTONE);
      // re-insert reuses the tombstone
      model = engine.insert(model, 37).model;
      expect(engine.search(model, 37).found).toBe(true);
    });
  }

  it('records collisions and readable frames', () => {
    const model = engine.build('linear', 11, [15, 4]);
    const { frames } = engine.insert(model, 26);
    expect(frames.at(-1)!.vars?.['collisions']).toBe(2);
    expect(frames.some((f) => String(f.vars?.['probe']).includes('(4 + 2) mod 11 = 6'))).toBe(true);
    const lines = engine.pseudocode('linear', 'insert').length;
    for (const f of frames) {
      expect(f.note.length).toBeGreaterThan(0);
      expect(f.line ?? 0).toBeLessThan(lines);
    }
  });
});
