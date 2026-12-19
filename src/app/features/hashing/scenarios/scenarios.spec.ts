import { CUCKOO_HASHING, CuckooMachine, cuckooHome, placeAll } from './cuckoo-hashing';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { LFU_CACHE, LfuMachine } from './lfu-cache';

describe('LFU cache', () => {
  it('evicts the least frequently used key, oldest first on a tie', () => {
    const m = new LfuMachine(2);
    m.op('put', 'A=1');
    m.op('put', 'B=2');
    m.op('get', 'a');
    m.op('put', 'C=3'); // B was used once, A twice
    expect(m.contents()).toEqual({ A: '1', C: '3' });
    m.op('get', 'C');
    m.op('put', 'D=4'); // tie at 2 uses: A is older
    expect(m.contents()).toEqual({ C: '3', D: '4' });
    expect(m.op('get', 'A').at(-1)!.vars!['hit']).toBe(false);
  });

  it('agrees with a brute-force model on random operations', () => {
    const rand = seededRandom(5);
    const m = new LfuMachine(3);
    let model: { k: string; v: string; f: number; at: number }[] = [];
    for (let i = 0; i < 300; i++) {
      const k = 'ABCDEF'[randomInt(rand, 0, 5)];
      const hit = model.find((e) => e.k === k);
      if (rand() < 0.5) {
        m.op('get', k);
        if (hit) Object.assign(hit, { f: hit.f + 1, at: i });
      } else {
        m.op('put', `${k}=${i}`);
        if (hit) Object.assign(hit, { v: String(i), f: hit.f + 1, at: i });
        else {
          if (model.length === 3) model = model.sort((a, b) => a.f - b.f || a.at - b.at).slice(1);
          model.push({ k, v: String(i), f: 1, at: i });
        }
      }
      expect(m.contents()).toEqual(Object.fromEntries(model.map((e) => [e.k, e.v])));
    }
  });

  it('rejects malformed input', () => {
    const m = LFU_CACHE.create({ capacity: '2' });
    expect(() => m.op('put', 'A')).toThrow(/key=value/);
    expect(() => m.op('get', 'A=1')).toThrow(/just a key/);
    expect(() => LFU_CACHE.create({ capacity: '0' })).toThrow();
  });
});

describe('cuckoo hashing', () => {
  it('keeps every key in one of its two homes and agrees with a set', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rand = seededRandom(seed);
      const m = new CuckooMachine(randomInt(rand, 3, 7));
      const model = new Set<number>();
      for (let step = 0; step < 60; step++) {
        const x = randomInt(rand, 0, 120);
        const op = model.has(x) ? (rand() < 0.5 ? 'delete' : 'lookup') : 'insert';
        if (op === 'insert' && model.size >= 20) continue;
        const frames = m.op(op, String(x));
        if (op === 'insert') model.add(x);
        if (op === 'delete') model.delete(x);
        if (op === 'lookup') expect(frames.at(-1)!.vars!['found']).toBe(true);
        expect(m.valid()).toBe(true);
        expect(m.keys()).toEqual([...model].sort((a, b) => a - b));
      }
      for (let x = 0; x <= 120; x++) {
        const v = m.op('lookup', String(x)).at(-1)!.vars!;
        expect(v['found'], `seed ${seed} key ${x}`).toBe(model.has(x));
        expect(Number(v['probes'])).toBeLessThanOrEqual(2);
      }
    }
  });

  it('rehashes into bigger tables when the kicks go round in a circle', () => {
    // 0, 9 and 18 share both homes when m = 3: h1 = 0, h2 = 0
    const m = new CuckooMachine(3);
    m.op('insert', '0');
    m.op('insert', '9');
    expect(cuckooHome(18, 1, 3)).toBe(0);
    expect(cuckooHome(18, 2, 3)).toBe(0);
    const last = m.op('insert', '18').at(-1)!;
    expect(last.vars!['rehashes']).toBe(1);
    expect(m.size).toBeGreaterThan(3);
    expect(m.keys()).toEqual([0, 9, 18]);
    expect(m.valid()).toBe(true);
    expect(placeAll([0, 9, 18], 3)).toBeNull();
  });

  it('rejects duplicates and bad keys', () => {
    const m = CUCKOO_HASHING.create({ size: '5' });
    m.op('insert', '7');
    expect(() => m.op('insert', '7')).toThrow(/already stored/);
    expect(() => m.op('insert', 'x')).toThrow(/whole number/);
    expect(m.op('delete', '8').at(-1)!.vars!['deleted']).toBe(false);
  });
});
