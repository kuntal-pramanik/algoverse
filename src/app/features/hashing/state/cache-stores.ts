import {
  DestroyRef,
  Injectable,
  Signal,
  WritableSignal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { BloomModel, BloomState, LruModel, LruState, Results } from '../models/cache';
import {
  BLOOM_CODE,
  BLOOM_DEFAULTS,
  BLOOM_LIMITS,
  BloomEngine,
  fpRate,
} from '../services/bloom-engine';
import { LRU_CODE, LRU_MAX_CAPACITY, LruEngine } from '../services/lru-engine';

/** Shared plumbing: model + code + error + player, frames animate on top of the final model. */
abstract class CacheStore<M, S> {
  readonly player = new StepPlayer<S>();
  protected readonly _model: WritableSignal<M>;
  protected readonly _code = signal<readonly string[]>([]);
  protected readonly _error = signal('');
  protected readonly _message = signal('');
  readonly model: Signal<M>;
  readonly code = this._code.asReadonly();
  readonly error = this._error.asReadonly();
  /** Result of the last operation in plain words. */
  readonly message = this._message.asReadonly();
  readonly view: Signal<S>;

  protected constructor(initial: M) {
    this._model = signal<M>(initial);
    this.model = this._model.asReadonly();
    this.view = computed<S>(() => this.player.current()?.state ?? this.render(this._model()));
    inject(DestroyRef).onDestroy(() => this.player.dispose());
  }

  protected abstract render(m: M): S;

  protected apply(r: Results<M, S>, message: string, autoplay = true): void {
    this._model.set(r.model);
    this._code.set(r.code);
    this._error.set('');
    this._message.set(message);
    this.player.load(r.frames, autoplay);
  }

  protected fail(message: string): false {
    this._error.set(message);
    return false;
  }

  protected int(text: string, label: string, min: number, max: number): number | null {
    const t = text.trim();
    if (!/^-?\d+$/.test(t)) {
      this.fail(`Please type a whole number for the ${label}.`);
      return null;
    }
    const n = Number(t);
    if (n < min || n > max) {
      this.fail(`Keep the ${label} between ${min} and ${max}.`);
      return null;
    }
    return n;
  }
}

/** LRU cache page state. */
@Injectable()
export class LruStore extends CacheStore<LruModel, LruState> {
  private readonly engine = inject(LruEngine);
  readonly size = computed(() => this.model().entries.length);
  readonly capacity = computed(() => this.model().capacity);
  readonly hitRate = computed(() => {
    const { hits, misses } = this.model();
    return hits + misses ? Math.round((hits / (hits + misses)) * 100) : 0;
  });

  constructor() {
    super(
      inject(LruEngine).create(3, [
        [1, 10],
        [2, 20],
        [3, 30],
      ]),
    );
    this._code.set(LRU_CODE.put);
    // a put into a full cache shows an eviction straight away
    this.apply(this.engine.put(this.model(), 4, 40), 'put(4, 40) evicted key 1', false);
  }

  protected render(m: LruModel): LruState {
    return this.engine.view(m);
  }

  get(keyText: string): boolean {
    const key = this.int(keyText, 'key', 0, 99);
    if (key === null) return false;
    const r = this.engine.get(this.model(), key);
    this.apply(r, r.value === -1 ? `get(${key}) → −1 (miss)` : `get(${key}) → ${r.value} (hit)`);
    return true;
  }

  put(keyText: string, valueText: string): boolean {
    const key = this.int(keyText, 'key', 0, 99);
    if (key === null) return false;
    const value = this.int(valueText, 'value', -999, 999);
    if (value === null) return false;
    const r = this.engine.put(this.model(), key, value);
    this.apply(
      r,
      r.evicted !== null
        ? `put(${key}, ${value}) evicted key ${r.evicted}`
        : `put(${key}, ${value})`,
    );
    return true;
  }

  setCapacity(text: string): boolean {
    const c = this.int(text, 'capacity', 1, LRU_MAX_CAPACITY);
    if (c === null) return false;
    this._model.set(this.engine.create(c));
    this._error.set('');
    this._message.set(`Empty cache with capacity ${c}.`);
    this.player.load([]);
    return true;
  }
}

/** Bloom filter page state. */
@Injectable()
export class BloomStore extends CacheStore<BloomModel, BloomState> {
  private readonly engine = inject(BloomEngine);
  readonly n = computed(() => this.model().items.length);
  readonly bitsSet = computed(() => this.model().bits.reduce((s, b) => s + b, 0));
  readonly rate = computed(() => fpRate(this.model().m, this.model().k, this.n()));

  constructor() {
    const engine = inject(BloomEngine);
    super(engine.create(BLOOM_DEFAULTS.m, BLOOM_DEFAULTS.k, BLOOM_DEFAULTS.items.slice(0, -1)));
    this._code.set(BLOOM_CODE.insert);
    const last = BLOOM_DEFAULTS.items[BLOOM_DEFAULTS.items.length - 1];
    this.apply(engine.insert(this.model(), last), `added "${last}"`, false);
  }

  protected render(m: BloomModel): BloomState {
    return this.engine.view(m);
  }

  insert(text: string): boolean {
    const w = this.word(text);
    if (!w) return false;
    if (this.n() >= BLOOM_LIMITS.items)
      return this.fail(`This demo holds up to ${BLOOM_LIMITS.items} words – reset to start again.`);
    this.apply(this.engine.insert(this.model(), w), `added "${w}"`);
    return true;
  }

  query(text: string): boolean {
    const w = this.word(text);
    if (!w) return false;
    const r = this.engine.query(this.model(), w);
    const label = {
      absent: 'definitely not in the set',
      maybe: 'probably in the set (correct)',
      'false-positive': 'probably in the set – a false positive!',
    }[r.verdict];
    this.apply(r, `"${w}": ${label}`);
    return true;
  }

  /** Looks for a word that triggers a false positive and animates its query. */
  demoFalsePositive(): boolean {
    const w = this.engine.findFalsePositive(this.model());
    if (!w)
      return this.fail(
        'No false positive among the test words yet – add more words or shrink m to make collisions likelier.',
      );
    this.query(w);
    return true;
  }

  configure(mText: string, kText: string): boolean {
    const m = this.int(mText, 'bit count m', BLOOM_LIMITS.mMin, BLOOM_LIMITS.mMax);
    if (m === null) return false;
    const k = this.int(kText, 'hash count k', BLOOM_LIMITS.kMin, BLOOM_LIMITS.kMax);
    if (k === null) return false;
    // keep the words, re-hash them into the new filter
    this._model.set(this.engine.create(m, k, this.model().items));
    this._error.set('');
    this._message.set(`Rebuilt with m = ${m} bits and k = ${k} hash functions.`);
    this.player.load([]);
    return true;
  }

  reset(): void {
    this._model.set(this.engine.create(this.model().m, this.model().k));
    this._error.set('');
    this._message.set('Empty filter.');
    this.player.load([]);
  }

  private word(text: string): string | null {
    const w = text.trim().toLowerCase();
    if (!w) {
      this.fail('Type a word first, e.g. "cat".');
      return null;
    }
    if (w.length > BLOOM_LIMITS.word || !/^[a-z0-9]+$/.test(w)) {
      this.fail(`Use letters and digits only, at most ${BLOOM_LIMITS.word} characters.`);
      return null;
    }
    return w;
  }
}
