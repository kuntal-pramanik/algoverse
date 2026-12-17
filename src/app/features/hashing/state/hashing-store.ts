import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { HASHING_DEFAULTS } from '../../../data/mocks/hashing';
import { StepPlayer } from '../../../shared/player/step-player';
import { freshSeed, randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { HashMode, HashModel, HashOp, HashState } from '../models/hashing';
import { HashResult, HashingEngine, MAX_KEYS, isPrime } from '../services/hashing-engine';

export const MIN_M = 3;
export const MAX_M = 31;

/** Page-scoped state for the hash table visualizer. */
@Injectable()
export class HashingStore {
  private readonly engine = inject(HashingEngine);
  readonly player = new StepPlayer<HashState>();

  private readonly _model = signal<HashModel>(
    this.engine.build('chaining', HASHING_DEFAULTS.m, HASHING_DEFAULTS.keys),
  );
  private readonly _op = signal<HashOp>('insert');
  private readonly _notice = signal('');

  readonly model = this._model.asReadonly();
  readonly mode = computed(() => this._model().mode);
  readonly m = computed(() => this._model().m);
  readonly op = this._op.asReadonly();
  /** Non-error feedback (e.g. non-prime size hint, search result). */
  readonly notice = this._notice.asReadonly();
  readonly code = computed(() => this.engine.pseudocode(this.mode(), this._op()));
  readonly view = computed<HashState>(
    () => this.player.current()?.state ?? this.engine.view(this._model()),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    // start with a colliding insert so the page has something to play right away
    this.apply('insert', this.engine.insert(this._model(), HASHING_DEFAULTS.demoKey), false);
  }

  setMode(mode: HashMode): void {
    if (mode === this.mode()) return;
    this.rebuild(mode, this.m());
  }

  /** Changes the table size; returns an error message or null. */
  setSize(raw: string | number): string | null {
    const m = Number(raw);
    if (!Number.isInteger(m) || m < MIN_M || m > MAX_M)
      return `Table size m must be a whole number from ${MIN_M} to ${MAX_M}.`;
    this.rebuild(this.mode(), m);
    this._notice.set(
      isPrime(m)
        ? ''
        : `${m} is not prime – keys sharing a factor with ${m} will crowd into fewer slots. Try a prime like 11 or 13.`,
    );
    return null;
  }

  insert(raw: string): string | null {
    const key = this.parseKey(raw);
    if (typeof key === 'string') return key;
    if (this._model().count >= MAX_KEYS)
      return `The demo table holds at most ${MAX_KEYS} keys – delete some or reset first.`;
    this.apply('insert', this.engine.insert(this._model(), key), true);
    return null;
  }

  search(raw: string): string | null {
    const key = this.parseKey(raw);
    if (typeof key === 'string') return key;
    const res = this.engine.search(this._model(), key);
    this.apply('search', res, true);
    this._notice.set(res.found ? `${key} found.` : `${key} is not in the table.`);
    return null;
  }

  remove(raw: string): string | null {
    const key = this.parseKey(raw);
    if (typeof key === 'string') return key;
    this.apply('delete', this.engine.remove(this._model(), key), true);
    return null;
  }

  insertRandom(seed = freshSeed()): void {
    const rand = seededRandom(seed);
    const existing = new Set(this.engine.keys(this._model()));
    let k = randomInt(rand, 1, 99);
    for (let tries = 0; existing.has(k) && tries < 50; tries++) k = randomInt(rand, 1, 99);
    this.insert(String(k));
  }

  reset(): void {
    this._model.set(this.engine.build(this.mode(), HASHING_DEFAULTS.m, HASHING_DEFAULTS.keys));
    this.apply('insert', this.engine.insert(this._model(), HASHING_DEFAULTS.demoKey), false);
  }

  clear(): void {
    this._model.set(this.engine.empty(this.mode(), this.m()));
    this._notice.set('');
    this.player.load([]);
  }

  private parseKey(raw: string): number | string {
    const t = raw.trim();
    if (!t) return 'Type a key first, e.g. 42.';
    if (!/^\d+$/.test(t)) return 'Keys must be whole non-negative numbers (e.g. 7, 42, 815).';
    const k = Number(t);
    if (k > 999) return 'Keep keys between 0 and 999 so the hash arithmetic stays readable.';
    return k;
  }

  private rebuild(mode: HashMode, m: number): void {
    const keys = this.engine.keys(this._model());
    this._model.set(this.engine.build(mode, m, keys));
    this._op.set('insert');
    this._notice.set('');
    this.player.load([
      {
        state: this.engine.view(this._model()),
        note: `Table rebuilt with ${mode === 'chaining' ? 'separate chaining' : `${mode} probing`} and m = ${this._model().m}. Insert, search or delete a key to watch it work.`,
        vars: { m: this._model().m, n: this._model().count },
      },
    ]);
  }

  private apply(op: HashOp, res: HashResult, autoplay: boolean): void {
    this._op.set(op);
    this._notice.set('');
    this._model.set(res.model);
    this.player.load(res.frames, autoplay);
  }
}
