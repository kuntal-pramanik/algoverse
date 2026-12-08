import { Injectable } from '@angular/core';
import { AlgorithmInfo, Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';
import { BitOp, MathChip, MathRow, MathState, MathTable, MathTopic } from '../models/math';

type Vars = Record<string, VarValue>;

const DIGITS = '0123456789ABCDEF';

const INFO: Record<MathTopic, AlgorithmInfo> = {
  sieve: {
    id: 'sieve',
    name: 'Sieve of Eratosthenes',
    pseudocode: [
      'isPrime[2..n] ← true',
      'for p ← 2 while p·p ≤ n',
      '  if isPrime[p]                    ▸ p survived → prime',
      '    for m ← p·p to n step p: isPrime[m] ← false',
      'every number still marked is prime',
    ],
  },
  gcd: {
    id: 'gcd',
    name: 'Extended Euclidean algorithm',
    pseudocode: [
      '(r₀, s₀, t₀) ← (a, 1, 0); (r₁, s₁, t₁) ← (b, 0, 1)',
      'while r₁ ≠ 0',
      '  q ← ⌊r₀ / r₁⌋',
      '  (r₀, r₁) ← (r₁, r₀ − q·r₁)          ▸ a mod b step',
      '  (s₀, s₁) ← (s₁, s₀ − q·s₁); (t₀, t₁) ← (t₁, t₀ − q·t₁)',
      'gcd ← r₀; x ← s₀; y ← t₀            ▸ a·x + b·y = gcd',
      'lcm ← a / gcd × b',
    ],
  },
  'fast-power': {
    id: 'fast-power',
    name: 'Binary exponentiation',
    pseudocode: [
      'result ← 1; base ← a mod m',
      'while n > 0',
      '  if n is odd: result ← result·base mod m',
      '  base ← base·base mod m             ▸ a^(2^k) for the next bit',
      '  n ← ⌊n / 2⌋                        ▸ next binary digit',
      'return result',
    ],
  },
  bits: {
    id: 'bits',
    name: 'Bit manipulation',
    pseudocode: [
      'and: r = a & b   (1 only if both bits are 1)',
      'or:  r = a | b   (1 if either bit is 1)',
      'xor: r = a ^ b   (1 if the bits differ)',
      'not: r = ~a      (flip every bit)',
      'shl: r = a << k  (× 2ᵏ)   shr: r = a >> k  (÷ 2ᵏ)',
      'set: a | (1 << k)   clear: a & ~(1 << k)   toggle: a ^ (1 << k)',
      'popcount: while x ≠ 0: x ← x & (x − 1); count++',
      'isPowerOf2: x > 0 and (x & (x − 1)) = 0',
    ],
  },
  'base-conversion': {
    id: 'base-conversion',
    name: 'Number base conversion',
    pseudocode: [
      'value ← Σ digitᵢ · fromⁱ          ▸ positional expansion',
      'digits ← empty',
      'while value > 0',
      '  r ← value mod to; value ← ⌊value / to⌋',
      '  prepend digit(r)                 ▸ remainders, last first',
      'answer ← digits',
    ],
  },
};

class MathTracer {
  readonly rec = new FrameRecorder<MathState>();

  snap(state: Partial<MathState>, note: string, line: number, vars: Vars = {}): boolean {
    return this.rec.add({
      state: { rows: [], chips: [], ...state },
      note,
      line,
      vars,
    });
  }
}

const big = (n: bigint | number): string => n.toLocaleString('en-US');

/** Pure frame generators for the math & bits visualizers. */
@Injectable({ providedIn: 'root' })
export class MathEngine {
  info(topic: MathTopic): AlgorithmInfo {
    return INFO[topic];
  }

  // ── Sieve ────────────────────────────────────────────────────────────

  sieve(n: number): Frame<MathState>[] {
    const t = new MathTracer();
    const cols = 10;
    const status: ('unknown' | 'prime' | 'composite')[] = new Array(n + 1).fill('unknown');
    status[0] = status[1] = 'composite';
    const primes = () => status.flatMap((s, i) => (s === 'prime' ? [i] : []));
    const grid = (hot: Map<number, VisualState> = new Map()): MatrixCell[][] => {
      const rows: MatrixCell[][] = [];
      for (let r = 0; r * cols < n; r++) {
        const row: MatrixCell[] = [];
        for (let c = 1; c <= cols; c++) {
          const v = r * cols + c;
          if (v > n) {
            row.push({ value: '', state: 'muted' });
            continue;
          }
          const st: VisualState =
            hot.get(v) ??
            (status[v] === 'prime' ? 'found' : status[v] === 'composite' ? 'muted' : 'default');
          row.push({ value: v, state: st });
        }
        rows.push(row);
      }
      return rows;
    };
    const chips = (p?: number): MathChip[] => [
      { label: 'n', value: String(n) },
      { label: '√n', value: Math.sqrt(n).toFixed(2) },
      ...(p
        ? [
            { label: 'p', value: String(p) },
            { label: 'p²', value: String(p * p) },
          ]
        : []),
      { label: 'primes so far', value: String(primes().length) },
    ];
    t.snap(
      { grid: grid(), chips: chips() },
      `Goal: list every prime up to ${n}. Instead of testing each number, the sieve starts from the smallest prime and crosses out all of its multiples – whatever is never crossed out must be prime. 1 is not prime, so it starts crossed out.`,
      0,
      { n },
    );
    for (let p = 2; p * p <= n && !t.rec.truncated; p++) {
      if (status[p] === 'composite') {
        t.snap(
          { grid: grid(new Map([[p, 'compare']])), chips: chips(p) },
          `${p} was already crossed out (it is a multiple of a smaller prime) → composite, skip it.`,
          2,
          { p },
        );
        continue;
      }
      status[p] = 'prime';
      t.snap(
        { grid: grid(new Map([[p, 'pivot']])), chips: chips(p) },
        `${p} survived every earlier pass, so it is prime. Cross out its multiples, starting at p² = ${p * p} – smaller multiples like ${p}·2 were already removed by smaller primes.`,
        2,
        { p, 'p²': p * p },
      );
      for (let m = p * p; m <= n; m += p) {
        const was = status[m];
        status[m] = 'composite';
        t.snap(
          {
            grid: grid(
              new Map<number, VisualState>([
                [p, 'pivot'],
                [m, 'removed'],
              ]),
            ),
            chips: chips(p),
          },
          was === 'composite'
            ? `${m} = ${p}·${m / p} is already crossed out – crossing it again changes nothing.`
            : `Cross out ${m} = ${p}·${m / p}: it has ${p} as a factor, so it cannot be prime.`,
          3,
          { p, m, 'm / p': m / p },
        );
        if (t.rec.truncated) break;
      }
    }
    const firstUnchecked = Math.floor(Math.sqrt(n)) + 1;
    for (let v = 2; v <= n; v++) if (status[v] === 'unknown') status[v] = 'prime';
    const list = primes();
    t.snap(
      { grid: grid(), chips: chips(), result: `${list.length} primes ≤ ${n}: ${list.join(', ')}` },
      `The next candidate ${firstUnchecked} has ${firstUnchecked}² = ${firstUnchecked * firstUnchecked} > ${n}, so every composite ≤ ${n} already has a smaller prime factor and was crossed out. All remaining numbers are prime: ${list.length} primes in total.`,
      4,
      { primes: list.length },
    );
    return t.rec.frames();
  }

  // ── GCD ──────────────────────────────────────────────────────────────

  gcd(a: number, b: number): Frame<MathState>[] {
    const t = new MathTracer();
    const columns = ['step', 'division', 'q', 'r', 'x (s)', 'y (t)'];
    const rows: { cells: string[]; state?: VisualState }[] = [
      { cells: ['0', 'start', '', String(a), '1', '0'] },
      { cells: ['1', 'start', '', String(b), '0', '1'] },
    ];
    const table = (hot = -1, st: VisualState = 'active'): MathTable => ({
      columns,
      rows: rows.map((r, i) => (i === hot ? { ...r, state: st } : r)),
    });
    const chips = (): MathChip[] => [
      { label: 'a', value: big(a) },
      { label: 'b', value: big(b) },
    ];
    t.snap(
      { table: table(), chips: chips() },
      `Goal: gcd(${a}, ${b}) – the largest number dividing both. Key fact: gcd(a, b) = gcd(b, a mod b), because any common divisor of a and b also divides the remainder. The extra columns x, y track how each remainder is built from a and b, giving a·x + b·y = gcd.`,
      0,
      { a, b },
    );
    let r0 = a;
    let r1 = b;
    let s0 = 1;
    let s1 = 0;
    let t0 = 0;
    let t1 = 1;
    let step = 2;
    while (r1 !== 0) {
      const q = Math.floor(r0 / r1);
      const r = r0 - q * r1;
      t.snap(
        { table: table(rows.length - 1, 'compare'), chips: chips() },
        `How many times does ${r1} fit into ${r0}? q = ⌊${r0} / ${r1}⌋ = ${q}.`,
        2,
        { r0, r1, q },
      );
      const s = s0 - q * s1;
      const tt = t0 - q * t1;
      rows.push({
        cells: [
          String(step++),
          `${r0} = ${q}·${r1} + ${r}`,
          String(q),
          String(r),
          String(s),
          String(tt),
        ],
      });
      t.snap(
        { table: table(rows.length - 1, 'new'), chips: chips() },
        `${r0} = ${q}·${r1} + ${r}. The remainder ${r} replaces the pair: gcd(${r0}, ${r1}) = gcd(${r1}, ${r}). x = ${s0} − ${q}·${s1} = ${s}, y = ${t0} − ${q}·${t1} = ${tt}.`,
        r === 0 ? 3 : 4,
        { q, r, x: s, y: tt },
      );
      [r0, r1] = [r1, r];
      [s0, s1] = [s1, s];
      [t0, t1] = [t1, tt];
    }
    const g = r0;
    const gRow = rows.length - 2;
    t.snap(
      { table: table(gRow, 'found'), chips: [...chips(), { label: 'gcd', value: big(g) }] },
      `The remainder hit 0, so the last non-zero remainder is the answer: gcd(${a}, ${b}) = ${g}. Check Bézout: ${a}·(${s0}) + ${b}·(${t0}) = ${a * s0 + b * t0}.`,
      5,
      { gcd: g, x: s0, y: t0 },
    );
    const lcm = (a / g) * b;
    t.snap(
      {
        table: table(gRow, 'found'),
        chips: [...chips(), { label: 'gcd', value: big(g) }, { label: 'lcm', value: big(lcm) }],
        result: `gcd = ${big(g)}, lcm = ${big(lcm)}, and ${a}·(${s0}) + ${b}·(${t0}) = ${g}`,
      },
      `lcm(a, b) = a / gcd × b = ${a} / ${g} × ${b} = ${big(lcm)} (dividing first avoids overflow). Done in ${rows.length - 2} division steps – Euclid needs at most about 5 × (digits of the smaller number).`,
      6,
      { lcm },
    );
    return t.rec.frames();
  }

  // ── Fast power ───────────────────────────────────────────────────────

  fastPower(a: number, n: number, m: number): Frame<MathState>[] {
    const t = new MathTracer();
    const bits = n.toString(2);
    const width = bits.length;
    const columns = ['k', 'bit', 'base = a^(2^k) mod m', 'result'];
    const rows: { cells: string[]; state?: VisualState }[] = [];
    const bitRow = (k: number, st: VisualState = 'compare'): MathRow => ({
      label: `n = ${n} in binary`,
      cells: [...bits].map((d, i) => {
        const pos = width - 1 - i;
        return {
          id: `b${pos}`,
          value: d,
          caption: `2^${pos}`,
          state: pos === k ? st : pos < k ? 'muted' : d === '1' ? 'frontier' : 'default',
        };
      }),
      pointers: k >= 0 && k < width ? [{ index: width - 1 - k, label: 'k', tone: 'active' }] : [],
    });
    const table = (hot = -1, st: VisualState = 'active'): MathTable => ({
      columns,
      rows: rows.map((r, i) => (i === hot ? { ...r, state: st } : r)),
    });
    const M = BigInt(m);
    let result = 1n;
    let base = BigInt(a) % M;
    let mults = 0;
    t.snap(
      { rows: [bitRow(-1)], table: table() },
      `Goal: ${a}^${n} mod ${m} without multiplying ${a} by itself ${n} times. Write n in binary (${bits}): ${a}^${n} is the product of ${a}^(2^k) for every 1-bit k. Squaring gives the next a^(2^k) for free, so only about 2·log₂n = ${2 * width} multiplications are needed.`,
      0,
      { a, n, m },
    );
    t.snap(
      {
        rows: [bitRow(0)],
        table: table(),
        chips: [
          { label: 'result', value: '1' },
          { label: 'base', value: String(base) },
        ],
      },
      `Start with result = 1 and base = a mod m = ${a} mod ${m} = ${base}.`,
      0,
      { result: 1, base: String(base) },
    );
    let rest = n;
    for (let k = 0; k < width; k++) {
      const bit = rest % 2;
      const before = result;
      if (bit === 1) {
        result = (result * base) % M;
        mults++;
      }
      rows.push({ cells: [String(k), String(bit), String(base), String(result)] });
      t.snap(
        {
          rows: [bitRow(k, bit ? 'found' : 'compare')],
          table: table(rows.length - 1, bit ? 'new' : 'active'),
          chips: [
            { label: 'result', value: String(result) },
            { label: 'base', value: String(base) },
          ],
        },
        bit
          ? `Bit ${k} is 1, so ${a}^(2^${k}) is part of the product: result = ${before}·${base} mod ${m} = ${result}.`
          : `Bit ${k} is 0 – ${a}^(2^${k}) is not needed, result stays ${result}.`,
        2,
        { k, bit, base: String(base), result: String(result) },
      );
      rest = Math.floor(rest / 2);
      if (rest > 0) {
        const old = base;
        base = (base * base) % M;
        mults++;
        t.snap(
          {
            rows: [bitRow(k + 1)],
            table: table(rows.length - 1),
            chips: [
              { label: 'result', value: String(result) },
              { label: 'base', value: String(base) },
            ],
          },
          `Square the base for the next bit: ${old}² mod ${m} = ${base} (= ${a}^(2^${k + 1}) mod ${m}). n becomes ⌊n / 2⌋ = ${rest}.`,
          3,
          { base: String(base), n: rest },
        );
      }
    }
    t.snap(
      {
        rows: [bitRow(width)],
        table: table(),
        chips: [{ label: 'result', value: String(result) }],
        result: `${a}^${n} mod ${m} = ${result}`,
      },
      `No bits left: ${a}^${n} mod ${m} = ${result}, using ${mults} multiplications instead of ${n - 1}.`,
      5,
      { result: String(result), multiplications: mults },
    );
    return t.rec.frames();
  }

  // ── Bits ─────────────────────────────────────────────────────────────

  bits(op: BitOp, a: number, b: number, k: number, width: 8 | 16): Frame<MathState>[] {
    const t = new MathTracer();
    const mask = (1 << width) - 1;
    a &= mask;
    b &= mask;
    const fmt = (v: number) =>
      `${v} = 0b${(v & mask).toString(2).padStart(width, '0')} = 0x${(v & mask).toString(16).toUpperCase()}`;
    /** Row of bits, MSB left. `hot` marks one bit index. */
    const row = (
      label: string,
      v: number,
      prefix: string,
      hot = -1,
      hotState: VisualState = 'compare',
      known: number = width,
    ): MathRow => ({
      label,
      cells: Array.from({ length: width }, (_, i) => {
        const pos = width - 1 - i;
        const bit = (v >> pos) & 1;
        return {
          id: `${prefix}${pos}`,
          value: pos < known ? String(bit) : '·',
          caption: String(pos),
          state: pos === hot ? hotState : pos >= known ? 'default' : bit ? 'frontier' : 'default',
        } satisfies CellDatum;
      }),
    });

    const binary = (
      name: string,
      symbol: string,
      rule: (x: number, y: number) => number,
      other: number,
      otherLabel: string,
      line: number,
      why: string,
    ) => {
      const r = rule(a, other) & mask;
      t.snap(
        {
          rows: [
            row('A', a, 'a'),
            row(otherLabel, other, 'b'),
            row('result', 0, 'r', -1, 'compare', 0),
          ],
        },
        `Goal: compute ${name}. ${why} Each bit position is handled independently – watch it column by column.`,
        line,
        { A: fmt(a), [otherLabel]: fmt(other) },
      );
      for (let pos = 0; pos < width; pos++) {
        const x = (a >> pos) & 1;
        const y = (other >> pos) & 1;
        const z = (r >> pos) & 1;
        t.snap(
          {
            rows: [
              row('A', a, 'a', pos),
              row(otherLabel, other, 'b', pos),
              row('result', r, 'r', pos, 'new', pos + 1),
            ],
          },
          `Bit ${pos}: ${x} ${symbol} ${y} = ${z}.`,
          line,
          { bit: pos, a: x, b: y, result: z },
        );
      }
      t.snap(
        {
          rows: [row('A', a, 'a'), row(otherLabel, other, 'b'), row('result', r, 'r')],
          result: `${name} → ${fmt(r)}`,
        },
        `Result: ${fmt(r)}.`,
        line,
        { result: r },
      );
    };

    switch (op) {
      case 'and':
        binary(
          'A & B',
          '&',
          (x, y) => x & y,
          b,
          'B',
          0,
          'AND keeps a 1 only where both numbers have a 1 – handy for masking bits out.',
        );
        break;
      case 'or':
        binary(
          'A | B',
          '|',
          (x, y) => x | y,
          b,
          'B',
          1,
          'OR gives 1 wherever either number has a 1 – handy for switching bits on.',
        );
        break;
      case 'xor':
        binary(
          'A ^ B',
          '^',
          (x, y) => x ^ y,
          b,
          'B',
          2,
          'XOR gives 1 where the bits differ – x ^ x = 0, so it is used for toggling and finding the odd one out.',
        );
        break;
      case 'set':
        binary(
          `set bit ${k}: A | (1 << ${k})`,
          '|',
          (x, y) => x | y,
          1 << k,
          `mask 1<<${k}`,
          5,
          `The mask 1 << ${k} = ${1 << k} has a single 1 at position ${k}; OR-ing switches that bit on and leaves the rest alone.`,
        );
        break;
      case 'clear':
        binary(
          `clear bit ${k}: A & ~(1 << ${k})`,
          '&',
          (x, y) => x & y,
          ~(1 << k) & mask,
          `mask ~(1<<${k})`,
          5,
          `The mask ~(1 << ${k}) is all 1s except a 0 at position ${k}; AND-ing forces that bit to 0 and keeps the rest.`,
        );
        break;
      case 'toggle':
        binary(
          `toggle bit ${k}: A ^ (1 << ${k})`,
          '^',
          (x, y) => x ^ y,
          1 << k,
          `mask 1<<${k}`,
          5,
          `XOR with 1 flips a bit and XOR with 0 keeps it, so the mask 1 << ${k} flips only bit ${k}.`,
        );
        break;
      case 'not': {
        const r = ~a & mask;
        t.snap(
          { rows: [row('A', a, 'a'), row('~A', 0, 'r', -1, 'compare', 0)] },
          `Goal: ~A – flip every one of the ${width} bits (1 → 0, 0 → 1). For an unsigned ${width}-bit number ~A = ${mask} − A.`,
          3,
          { A: fmt(a) },
        );
        for (let pos = 0; pos < width; pos++)
          t.snap(
            { rows: [row('A', a, 'a', pos), row('~A', r, 'r', pos, 'new', pos + 1)] },
            `Bit ${pos}: ${(a >> pos) & 1} → ${(r >> pos) & 1}.`,
            3,
            { bit: pos },
          );
        t.snap(
          { rows: [row('A', a, 'a'), row('~A', r, 'r')], result: `~A → ${fmt(r)}` },
          `Result: ${fmt(r)} (${mask} − ${a} = ${r}).`,
          3,
          { result: r },
        );
        break;
      }
      case 'shl':
      case 'shr': {
        const left = op === 'shl';
        const r = (left ? a << k : a >> k) & mask;
        t.snap(
          { rows: [row('A', a, 'a')] },
          left
            ? `Goal: A << ${k} – slide every bit ${k} places to the left and fill with 0s. Each place is worth double, so this multiplies by 2^${k} = ${1 << k} (bits pushed past position ${width - 1} are lost).`
            : `Goal: A >> ${k} – slide every bit ${k} places to the right; the ${k} lowest bits fall off. This is integer division by 2^${k} = ${1 << k}.`,
          4,
          { A: fmt(a), k },
        );
        // Same row index → same component instance, ids follow their origin bit so the cells slide.
        const cells: CellDatum[] = Array.from({ length: width }, (_, i) => {
          const pos = width - 1 - i;
          const origin = left ? pos - k : pos + k;
          const inRange = origin >= 0 && origin < width;
          const bit = inRange ? (a >> origin) & 1 : 0;
          return {
            id: inRange ? `a${origin}` : `z${pos}`,
            value: String(bit),
            caption: String(pos),
            state: inRange ? (bit ? 'frontier' : 'default') : 'new',
          };
        });
        t.snap(
          {
            rows: [{ label: left ? `A << ${k}` : `A >> ${k}`, cells }],
            result: `${left ? `A << ${k}` : `A >> ${k}`} → ${fmt(r)}`,
          },
          left
            ? `Bits moved ${k} to the left, new 0s enter on the right: ${a} × ${1 << k} = ${a * (1 << k)}${a * (1 << k) > mask ? `, which overflows ${width} bits → ${r}` : ''}.`
            : `Bits moved ${k} to the right, 0s enter on the left: ⌊${a} / ${1 << k}⌋ = ${r}.`,
          4,
          { result: r },
        );
        break;
      }
      case 'popcount': {
        let x = a;
        let count = 0;
        t.snap(
          { rows: [row('x', x, 'x')], chips: [{ label: 'count', value: '0' }] },
          `Goal: count the 1-bits of ${fmt(a)}. Kernighan's trick: x − 1 flips the lowest 1-bit and every 0 below it, so x & (x − 1) erases exactly one 1-bit per round.`,
          6,
          { x: a },
        );
        while (x !== 0 && !t.rec.truncated) {
          const low = x & -x;
          const pos = Math.log2(low);
          const next = x & (x - 1);
          count++;
          t.snap(
            {
              rows: [
                row('x', x, 'x', pos, 'swap'),
                row('x − 1', (x - 1) & mask, 'y', pos, 'compare'),
                row('x & (x − 1)', next, 'n', pos, 'new'),
              ],
              chips: [{ label: 'count', value: String(count) }],
            },
            `Lowest 1-bit is at position ${pos}. ${x} & ${x - 1} = ${next} clears it → count = ${count}.`,
            6,
            { x, 'x − 1': x - 1, next, count },
          );
          x = next;
        }
        t.snap(
          {
            rows: [row('x', a, 'x')],
            chips: [{ label: 'count', value: String(count) }],
            result: `popcount(${a}) = ${count}`,
          },
          `x reached 0 after ${count} rounds, so ${a} has ${count} one-bits – the loop ran once per 1-bit, not once per bit.`,
          6,
          { popcount: count },
        );
        break;
      }
      case 'pow2': {
        const prev = (a - 1) & mask;
        const and = a & prev;
        const yes = a > 0 && and === 0;
        t.snap(
          { rows: [row('x', a, 'x')] },
          `Goal: is ${a} a power of two? A power of two has exactly one 1-bit. Subtracting 1 turns that bit into 0 and all lower bits into 1, so x & (x − 1) is 0 only for powers of two.`,
          7,
          { x: a },
        );
        t.snap(
          {
            rows: [row('x', a, 'x'), row('x − 1', prev, 'y'), row('x & (x − 1)', and, 'n')],
            result: yes
              ? `${a} is a power of two (2^${Math.log2(a)})`
              : `${a} is not a power of two`,
          },
          a === 0
            ? '0 has no 1-bits at all, so it is not a power of two (that is why the check needs x > 0).'
            : yes
              ? `${a} & ${a - 1} = 0 → yes, ${a} = 2^${Math.log2(a)}.`
              : `${a} & ${a - 1} = ${and} ≠ 0 → more than one 1-bit, so no.`,
          7,
          { 'x & (x − 1)': and, answer: yes },
        );
        break;
      }
    }
    return t.rec.frames();
  }

  // ── Base conversion ──────────────────────────────────────────────────

  baseConversion(input: string, from: number, to: number): Frame<MathState>[] {
    const t = new MathTracer();
    const src = input.toUpperCase();
    const digits = [...src];
    const L = digits.length;
    const inRow = (hot = -1): MathRow => ({
      label: `${src} in base ${from}`,
      cells: digits.map((d, i) => {
        const pos = L - 1 - i;
        return {
          id: `i${i}`,
          value: d,
          caption: `${from}^${pos}`,
          state: pos === hot ? 'compare' : pos < hot ? 'default' : hot >= 0 ? 'visited' : 'default',
        };
      }),
    });
    const expRows: { cells: string[]; state?: VisualState }[] = [];
    let value = 0;
    t.snap(
      { rows: [inRow()] },
      `Goal: rewrite ${src} (base ${from}) in base ${to}. Step 1 turns it into an ordinary number by adding up digit × place value; step 2 repeatedly divides by ${to} – the remainders are the new digits.`,
      0,
      { from, to },
    );
    if (from === 10) {
      value = Number(src);
      t.snap(
        { rows: [inRow()], chips: [{ label: 'value', value: String(value) }] },
        `The input is already base 10, so its value is simply ${value}.`,
        0,
        { value },
      );
    } else {
      for (let pos = L - 1; pos >= 0; pos--) {
        const d = DIGITS.indexOf(digits[L - 1 - pos]);
        const w = from ** pos;
        value += d * w;
        expRows.push({
          cells: [
            digits[L - 1 - pos],
            `${from}^${pos} = ${w}`,
            `${d} × ${w} = ${d * w}`,
            String(value),
          ],
        });
        t.snap(
          {
            rows: [inRow(pos)],
            table: {
              columns: ['digit', 'place value', 'term', 'running total'],
              rows: expRows.map((r, i) => (i === expRows.length - 1 ? { ...r, state: 'new' } : r)),
            },
            chips: [{ label: 'value', value: String(value) }],
          },
          `Digit ${digits[L - 1 - pos]} (= ${d}) sits at place ${pos}, worth ${from}^${pos} = ${w}: add ${d} × ${w} = ${d * w} → total ${value}.`,
          0,
          { digit: d, weight: w, total: value },
        );
      }
    }
    const divRows: { cells: string[]; state?: VisualState }[] = [];
    const out: CellDatum[] = [];
    const outRow = (): MathRow => ({ label: `result in base ${to}`, cells: [...out] });
    let v = value;
    let produced = 0;
    if (v === 0) out.push({ id: 'd0', value: '0', state: 'found' });
    t.snap(
      {
        rows: [outRow()],
        table: { columns: ['value', `÷ ${to}`, 'quotient', 'remainder → digit'], rows: [] },
        chips: [{ label: 'value', value: String(value) }],
      },
      `Step 2: divide ${value} by ${to} again and again. Each remainder (0…${to - 1}) is the next digit, starting from the rightmost one.`,
      1,
      { value },
    );
    while (v > 0 && !t.rec.truncated) {
      const q = Math.floor(v / to);
      const r = v % to;
      divRows.push({ cells: [String(v), `${v} ÷ ${to}`, String(q), `${r} → ${DIGITS[r]}`] });
      out.unshift({
        id: `d${produced++}`,
        value: DIGITS[r],
        caption: `${to}^${produced - 1}`,
        state: 'new',
      });
      for (let i = 1; i < out.length; i++) out[i] = { ...out[i], state: 'visited' };
      t.snap(
        {
          rows: [outRow()],
          table: {
            columns: ['value', `÷ ${to}`, 'quotient', 'remainder → digit'],
            rows: divRows.map((row, i) =>
              i === divRows.length - 1 ? { ...row, state: 'new' } : row,
            ),
          },
          chips: [{ label: 'value', value: String(q) }],
        },
        `${v} = ${q} × ${to} + ${r}: remainder ${r} becomes digit ${DIGITS[r]}, placed in front of the digits found so far; continue with the quotient ${q}.`,
        3,
        { value: v, quotient: q, remainder: r },
      );
      v = q;
    }
    const answer = value.toString(to).toUpperCase();
    for (let i = 0; i < out.length; i++) out[i] = { ...out[i], state: 'found' };
    t.snap(
      {
        rows: [outRow()],
        table: { columns: ['value', `÷ ${to}`, 'quotient', 'remainder → digit'], rows: divRows },
        result: `${src}₍${from}₎ = ${value}₍₁₀₎ = ${answer}₍${to}₎`,
      },
      `The quotient reached 0. Reading the remainders from last to first gives ${answer} in base ${to}.`,
      5,
      { answer },
    );
    return t.rec.frames();
  }
}

/** Parses digits of `text` in `base`; returns NaN when a digit is invalid. */
export function parseInBase(text: string, base: number): number {
  const s = text.trim().toUpperCase();
  if (!s) return NaN;
  let v = 0;
  for (const ch of s) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= base) return NaN;
    v = v * base + d;
  }
  return v;
}
