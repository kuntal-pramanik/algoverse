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
