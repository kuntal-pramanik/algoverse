import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { MATH_DEFAULTS, MATH_LIMITS } from '../../../data/mocks/math';
import { Frame } from '../../../shared/player/frame';
import { StepPlayer } from '../../../shared/player/step-player';
import { BIT_OPS, BitOp, MathState, MathTopic } from '../models/math';
import { MathEngine, parseInBase } from '../services/math-engine';

const isWhole = (v: number) => Number.isFinite(v) && Number.isInteger(v);

/** Page-scoped state for the math & bits visualizers. Setters return an error message or null. */
@Injectable()
export class MathStore {
  private readonly engine = inject(MathEngine);
  readonly player = new StepPlayer<MathState>();

  private readonly _topic = signal<MathTopic>('sieve');
  readonly topic = this._topic.asReadonly();
  readonly info = computed(() => this.engine.info(this._topic()));

  // inputs per topic
  readonly sieveN = signal<number>(MATH_DEFAULTS.sieve.n);
  readonly gcdA = signal<number>(MATH_DEFAULTS.gcd.a);
  readonly gcdB = signal<number>(MATH_DEFAULTS.gcd.b);
  readonly powA = signal<number>(MATH_DEFAULTS.power.a);
  readonly powN = signal<number>(MATH_DEFAULTS.power.n);
  readonly powM = signal<number>(MATH_DEFAULTS.power.m);
  readonly bitOp = signal<BitOp>('and');
  readonly bitA = signal<number>(MATH_DEFAULTS.bits.a);
  readonly bitB = signal<number>(MATH_DEFAULTS.bits.b);
  readonly bitK = signal<number>(MATH_DEFAULTS.bits.k);
  readonly bitWidth = signal<8 | 16>(MATH_DEFAULTS.bits.width);
  readonly baseValue = signal<string>(MATH_DEFAULTS.base.value);
  readonly baseFrom = signal<number>(MATH_DEFAULTS.base.from);
  readonly baseTo = signal<number>(MATH_DEFAULTS.base.to);

  readonly bitNeeds = computed(() => BIT_OPS.find((o) => o.id === this.bitOp())?.needs ?? 'none');
  readonly view = computed<MathState>(
    () => this.player.current()?.state ?? { rows: [], chips: [] },
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild();
  }

  selectTopic(topic: MathTopic): void {
    if (topic === this._topic()) return;
    this._topic.set(topic);
    this.rebuild();
  }

  setSieve(n: number): string | null {
    if (!isWhole(n) || n < MATH_LIMITS.sieveMin || n > MATH_LIMITS.sieveMax)
      return `Pick a whole number between ${MATH_LIMITS.sieveMin} and ${MATH_LIMITS.sieveMax} so the grid stays readable.`;
    this.sieveN.set(n);
    return this.run();
  }

  setGcd(a: number, b: number): string | null {
    if (!isWhole(a) || !isWhole(b) || a < 1 || b < 1)
      return 'Both numbers must be positive whole numbers.';
    if (a > MATH_LIMITS.gcdMax || b > MATH_LIMITS.gcdMax)
      return 'Keep both numbers at or below 1,000,000,000.';
    this.gcdA.set(a);
    this.gcdB.set(b);
    return this.run();
  }

  setPower(a: number, n: number, m: number): string | null {
    if (![a, n, m].every(isWhole)) return 'a, n and m must be whole numbers.';
    if (a < 0 || a > MATH_LIMITS.powerAMax) return 'Keep the base a between 0 and 1,000,000,000.';
    if (n < 1 || n > MATH_LIMITS.powerNMax)
      return 'The exponent n must be between 1 and 1,000,000,000,000.';
    if (m < 2 || m > MATH_LIMITS.powerMMax)
      return 'The modulus m must be between 2 and 1,000,000,000.';
    this.powA.set(a);
    this.powN.set(n);
    this.powM.set(m);
    return this.run();
  }

  setBits(op: BitOp, a: number, b: number, k: number, width: 8 | 16): string | null {
    const max = width === 8 ? 255 : 65535;
    if (![a, b, k].every(isWhole)) return 'A, B and k must be whole numbers.';
    if (a < 0 || a > max || b < 0 || b > max)
      return `With ${width} bits, A and B must be between 0 and ${max}.`;
    if (k < 0 || k >= width) return `k must be a bit position between 0 and ${width - 1}.`;
    this.bitOp.set(op);
    this.bitA.set(a);
    this.bitB.set(b);
    this.bitK.set(k);
    this.bitWidth.set(width);
    return this.run();
  }

  setBase(value: string, from: number, to: number): string | null {
    if (![from, to].every((x) => isWhole(x) && x >= 2 && x <= 16))
      return 'Both bases must be between 2 and 16.';
    const clean = value.trim().toUpperCase();
    const v = parseInBase(clean, from);
    if (!clean || Number.isNaN(v))
      return `"${value}" is not a valid base-${from} number – allowed digits are ${'0123456789ABCDEF'.slice(0, from)}.`;
    if (v > MATH_LIMITS.baseMax) return 'Keep the value below 2,147,483,647 (2³¹ − 1).';
    this.baseValue.set(clean);
    this.baseFrom.set(from);
    this.baseTo.set(to);
    return this.run();
  }

  private run(): null {
    this.rebuild();
    return null;
  }

  private frames(): Frame<MathState>[] {
    switch (this._topic()) {
      case 'sieve':
        return this.engine.sieve(this.sieveN());
      case 'gcd':
        return this.engine.gcd(this.gcdA(), this.gcdB());
      case 'fast-power':
        return this.engine.fastPower(this.powA(), this.powN(), this.powM());
      case 'bits':
        return this.engine.bits(
          this.bitOp(),
          this.bitA(),
          this.bitB(),
          this.bitK(),
          this.bitWidth(),
        );
      case 'base-conversion':
        return this.engine.baseConversion(this.baseValue(), this.baseFrom(), this.baseTo());
    }
  }

  private rebuild(): void {
    this.player.load(this.frames());
  }
}
