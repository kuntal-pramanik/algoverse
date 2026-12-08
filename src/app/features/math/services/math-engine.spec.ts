import { TestBed } from '@angular/core/testing';
import { BIT_OPS, MATH_TOPICS } from '../models/math';
import { MathEngine, parseInBase } from './math-engine';

const brutePrimes = (n: number) => {
  const out: number[] = [];
  for (let v = 2; v <= n; v++) {
    let ok = true;
    for (let d = 2; d * d <= v; d++) if (v % d === 0) ok = false;
    if (ok) out.push(v);
  }
  return out;
};
const bruteGcd = (a: number, b: number): number => (b === 0 ? a : bruteGcd(b, a % b));
const bruteModPow = (a: number, n: number, m: number) => {
  let r = 1n;
  for (let i = 0; i < n; i++) r = (r * BigInt(a)) % BigInt(m);
  return r;
};

describe('MathEngine', () => {
  let engine: MathEngine;
  beforeEach(() => (engine = TestBed.inject(MathEngine)));

  it('sieve marks exactly the primes', () => {
    for (const n of [10, 30, 97, 100, 200]) {
      const last = engine.sieve(n).at(-1)!;
      const found = last.state
        .grid!.flat()
        .filter((c) => c.state === 'found')
        .map((c) => Number(c.value));
      expect(found, `n=${n}`).toEqual(brutePrimes(n));
    }
  });

  it('extended gcd satisfies Bézout and gives the lcm', () => {
    for (const [a, b] of [
      [240, 46],
      [1071, 462],
      [89, 55],
      [17, 5],
      [12, 12],
      [7, 21],
    ]) {
      const frames = engine.gcd(a, b);
      const g = bruteGcd(a, b);
      const gcdFrame = frames.find((f) => f.vars?.['gcd'] !== undefined)!;
      const x = Number(gcdFrame.vars!['x']);
      const y = Number(gcdFrame.vars!['y']);
      expect(gcdFrame.vars!['gcd']).toBe(g);
      expect(a * x + b * y).toBe(g);
      expect(frames.at(-1)!.vars!['lcm']).toBe((a / g) * b);
    }
  });

  it('fast power matches repeated multiplication', () => {
    for (const [a, n, m] of [
      [3, 13, 1000],
      [2, 10, 1_000_000],
      [7, 1, 13],
      [10, 25, 97],
      [123456789, 200, 1_000_000_007],
    ]) {
      const last = engine.fastPower(a, n, m).at(-1)!;
      expect(last.vars!['result'], `${a}^${n} mod ${m}`).toBe(String(bruteModPow(a, n, m)));
      expect(Number(last.vars!['multiplications'])).toBeLessThanOrEqual(
        2 * Math.ceil(Math.log2(n + 1)),
      );
    }
  });

  it('fast power handles huge exponents with BigInt', () => {
    const last = engine.fastPower(2, 1_000_000_000_000, 1_000_000_007).at(-1)!;
    expect(last.state.result).toContain('mod 1000000007');
  });

  it('bit operations compute the right result', () => {
    const a = 0b1011_0110;
    const b = 0b0110_1100;
    const k = 2;
    const expected: Record<string, number> = {
      and: a & b,
      or: a | b,
      xor: a ^ b,
      not: ~a & 255,
      shl: (a << k) & 255,
      shr: a >> k,
      set: a | (1 << k),
      clear: a & ~(1 << k) & 255,
      toggle: a ^ (1 << k),
    };
    for (const op of BIT_OPS.map((o) => o.id)) {
      const last = engine.bits(op, a, b, k, 8).at(-1)!;
      if (op in expected) {
        const bits = last.state.rows
          .at(-1)!
          .cells.map((c) => c.value)
          .join('');
        expect(parseInt(bits, 2), op).toBe(expected[op]);
      }
    }
    expect(engine.bits('popcount', a, 0, 0, 8).at(-1)!.vars!['popcount']).toBe(5);
    expect(engine.bits('pow2', 64, 0, 0, 8).at(-1)!.vars!['answer']).toBe(true);
    expect(engine.bits('pow2', 96, 0, 0, 8).at(-1)!.vars!['answer']).toBe(false);
    expect(engine.bits('pow2', 0, 0, 0, 8).at(-1)!.vars!['answer']).toBe(false);
  });

  it('shift keeps cell ids of moved bits so they can slide', () => {
    const frames = engine.bits('shl', 0b0000_0011, 0, 2, 8);
    const ids = frames.at(-1)!.state.rows[0].cells.map((c) => c.id);
    expect(ids).toContain('a0');
    expect(ids).toContain('a1');
    expect(ids.filter((id) => String(id).startsWith('z')).length).toBe(2);
  });

  it('base conversion round-trips', () => {
    for (const [v, from, to] of [
      ['2024', 10, 2],
      ['255', 10, 16],
      ['1011011', 2, 10],
      ['BEEF', 16, 8],
      ['0', 10, 2],
      ['ZZ', 36, 10],
    ] as const) {
      if (from > 16) {
        expect(parseInBase(v, 16)).toBeNaN();
        continue;
      }
      const last = engine.baseConversion(v, from, to).at(-1)!;
      expect(last.vars!['answer']).toBe(parseInt(v, from).toString(to).toUpperCase());
    }
  });

  it('every topic has intro notes and valid pseudocode lines', () => {
    const runs = {
      sieve: engine.sieve(30),
      gcd: engine.gcd(48, 18),
      'fast-power': engine.fastPower(3, 5, 7),
      bits: engine.bits('xor', 5, 3, 0, 8),
      'base-conversion': engine.baseConversion('42', 10, 2),
    };
    for (const topic of MATH_TOPICS) {
      const frames = runs[topic];
      expect(frames[0].note).toContain('Goal');
      const lines = engine.info(topic).pseudocode.length;
      for (const f of frames) {
        expect(f.note.length).toBeGreaterThan(0);
        expect(f.line ?? -1).toBeLessThan(lines);
      }
    }
  });
});
