import { TestBed } from '@angular/core/testing';
import { COIN_PRESETS } from '../../../data/mocks/greedy';
import { COIN_CODE, CoinEngine } from './coin-engine';
import { parseCoins } from './greedy-parse';

describe('CoinEngine', () => {
  let engine: CoinEngine;
  beforeEach(() => (engine = TestBed.inject(CoinEngine)));

  it('US coins: greedy is optimal (63 = 2×25 + 1×10 + 3×1 → 6 coins)', () => {
    const last = engine.generate({ coins: [1, 5, 10, 25], amount: 63 }).at(-1)!.state;
    expect(last.remaining).toBe(0);
    expect(last.greedyCount).toBe(6);
    expect(last.optimal?.count).toBe(6);
    expect(last.pile).toEqual([
      { coin: 25, count: 2 },
      { coin: 10, count: 1 },
      { coin: 1, count: 3 },
    ]);
  });

  it('1,3,4 for 6: greedy 3 coins vs optimal 2', () => {
    const input = { coins: [1, 3, 4], amount: 6 };
    expect(engine.greedy(input).count).toBe(3);
    const opt = engine.optimal(input)!;
    expect(opt.count).toBe(2);
    expect(opt.pile).toEqual([{ coin: 3, count: 2 }]);
  });

  it('3,4 for 6: greedy gets stuck, DP finds 3+3', () => {
    const last = engine.generate({ coins: [3, 4], amount: 6 }).at(-1)!.state;
    expect(last.remaining).toBe(2);
    expect(last.optimal?.count).toBe(2);
  });

  it('reports impossible amounts', () => {
    expect(engine.optimal({ coins: [4, 6], amount: 7 })).toBeNull();
  });

  for (const preset of COIN_PRESETS) {
    it(`frames are valid: ${preset.label}`, () => {
      const r = parseCoins(preset.text, preset.number);
      if (!r.ok) throw new Error(r.error);
      const frames = engine.generate(r.value);
      const last = frames.at(-1)!.state;
      const paid = last.pile.reduce((s, p) => s + p.coin * p.count, 0);
      expect(paid + last.remaining).toBe(r.value.amount);
      if (last.optimal)
        expect(last.optimal.count).toBeLessThanOrEqual(
          last.remaining ? Infinity : last.greedyCount,
        );
      frames.forEach((f) => expect(f.line!).toBeLessThan(COIN_CODE.length));
    });
  }
});
