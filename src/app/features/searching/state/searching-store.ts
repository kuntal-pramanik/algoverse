import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { freshSeed, randomInt, seededRandom } from '../../../shared/random/seeded-random';
import {
  ALLOWS_DUPLICATES,
  SearchAlgorithmId,
  SearchPreset,
  SearchState,
} from '../models/searching';
import { SearchingEngine } from '../services/searching-engine';

export const MIN_SEARCH_SIZE = 6;
export const MAX_SEARCH_SIZE = 24;

/** Page-scoped state for the searching visualizer. */
@Injectable()
export class SearchingStore {
  private readonly engine = inject(SearchingEngine);
  readonly player = new StepPlayer<SearchState>();

  private readonly _algorithm = signal<SearchAlgorithmId>('linear');
  private readonly _preset = signal<SearchPreset>('random');
  private readonly _size = signal(16);
  private readonly _input = signal<readonly number[]>(this.engine.createInput('random', 16));
  private readonly _target = signal(this._input()[11]);

  readonly algorithm = this._algorithm.asReadonly();
  readonly preset = this._preset.asReadonly();
  readonly size = this._size.asReadonly();
  readonly input = this._input.asReadonly();
  readonly target = this._target.asReadonly();
  readonly info = computed(() => this.engine.info(this._algorithm()));

  readonly view = computed<SearchState>(
    () =>
      this.player.current()?.state ?? {
        cells: this._input().map((value, id) => ({ id, value })),
        pointers: [],
        probes: 0,
      },
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(true);
  }

  /** True when the current algorithm is meant for data with repeated values. */
  readonly duplicates = computed(() => ALLOWS_DUPLICATES.includes(this._algorithm()));

  selectAlgorithm(id: SearchAlgorithmId): void {
    if (id === this._algorithm()) return;
    const hadDuplicates = this.duplicates();
    this._algorithm.set(id);
    if (hadDuplicates !== this.duplicates()) {
      // switch between distinct data and data with repeated values
      const a = this.engine.createInput(this._preset(), this._size(), 21, this.duplicates());
      this._input.set(a);
      this._target.set(this.duplicates() ? this.mostRepeated(a) : a[Math.floor(a.length * 0.7)]);
    }
    this.rebuild(true);
  }

  /**
   * Uses the learner's own numbers. Searching (except linear) needs sorted,
   * distinct data, so values are sorted and de-duplicated; returns a note.
   */
  setCustom(values: readonly number[]): string {
    const rounded = values.map((v) => Math.round(v));
    const clean = (this.duplicates() ? rounded : [...new Set(rounded)])
      .sort((a, b) => a - b)
      .slice(0, MAX_SEARCH_SIZE);
    if (clean.length < 2) return 'Enter at least two different numbers.';
    const changed = clean.length !== values.length || clean.some((v, i) => v !== values[i]);
    this._input.set(clean);
    this._size.set(clean.length);
    if (!clean.includes(this._target())) this._target.set(clean[Math.floor(clean.length / 2)]);
    this.rebuild(true);
    if (!changed) return '';
    return this.duplicates()
      ? 'Sorted – lower/upper bound need sorted input (duplicates are kept on purpose).'
      : 'Sorted (and removed duplicates) – these algorithms need sorted input.';
  }

  setTarget(value: number): void {
    if (!Number.isFinite(value)) return;
    this._target.set(Math.round(value));
    this.rebuild(true);
  }

  /** Picks a value that exists in the array. */
  randomPresentTarget(): void {
    const a = this._input();
    this._target.set(a[randomInt(seededRandom(freshSeed()), 0, a.length - 1)]);
    this.rebuild(true);
  }

  /** Picks a value guaranteed to be missing. */
  missingTarget(): void {
    const a = new Set(this._input());
    let v = randomInt(seededRandom(freshSeed()), 1, 99);
    while (a.has(v)) v++;
    this._target.set(v);
    this.rebuild(true);
  }

  setPreset(preset: SearchPreset): void {
    this._preset.set(preset);
    this.regenerate();
  }

  setSize(size: number): void {
    this._size.set(Math.min(MAX_SEARCH_SIZE, Math.max(MIN_SEARCH_SIZE, Math.round(size))));
    this.regenerate();
  }

  run(): void {
    this.rebuild(true);
  }

  private regenerate(): void {
    const a = this.engine.createInput(this._preset(), this._size(), freshSeed(), this.duplicates());
    this._input.set(a);
    this._target.set(this.duplicates() ? this.mostRepeated(a) : a[Math.floor(a.length * 0.7)]);
    this.rebuild(false);
  }

  /** The value with the longest run – the most interesting bounds target. */
  private mostRepeated(a: readonly number[]): number {
    let best = a[0];
    let bestCount = 0;
    for (const v of new Set(a)) {
      const c = a.filter((x) => x === v).length;
      if (c > bestCount) {
        best = v;
        bestCount = c;
      }
    }
    return best;
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(
      this.engine.generate(this._algorithm(), this._input(), this._target()),
      autoplay,
    );
  }
}
