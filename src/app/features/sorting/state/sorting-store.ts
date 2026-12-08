import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { freshSeed } from '../../../shared/random/seeded-random';
import { InputPreset, SortAlgorithmId, SortState } from '../models/sorting';
import { SortingEngine } from '../services/sorting-engine';

export const MIN_SIZE = 4;
export const MAX_SIZE = 48;

/** Page-scoped state for the sorting visualizer. */
@Injectable()
export class SortingStore {
  private readonly engine = inject(SortingEngine);

  readonly player = new StepPlayer<SortState>();

  private readonly _algorithm = signal<SortAlgorithmId>('bubble');
  private readonly _preset = signal<InputPreset>('random');
  private readonly _size = signal(14);
  private readonly _input = signal<readonly number[]>(this.engine.createInput('random', 14));

  readonly algorithm = this._algorithm.asReadonly();
  readonly preset = this._preset.asReadonly();
  readonly size = this._size.asReadonly();
  readonly input = this._input.asReadonly();
  readonly info = computed(() => this.engine.info(this._algorithm()));

  /** What the canvas draws: current frame, or the raw input before the first run. */
  readonly view = computed<SortState>(
    () =>
      this.player.current()?.state ?? {
        bars: this._input().map((value, id) => ({ id, value })),
        comparisons: 0,
        writes: 0,
      },
  );
  readonly max = computed(() => Math.max(1, ...this._input()));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  selectAlgorithm(id: SortAlgorithmId): void {
    if (id === this._algorithm()) return;
    this._algorithm.set(id);
    this.rebuild(false);
  }

  setPreset(preset: InputPreset): void {
    this._preset.set(preset);
    this._input.set(this.engine.createInput(preset, this._size(), freshSeed()));
    this.rebuild(false);
  }

  setSize(size: number): void {
    const n = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(size)));
    this._size.set(n);
    this._input.set(this.engine.createInput(this._preset(), n, freshSeed()));
    this.rebuild(false);
  }

  shuffle(): void {
    this._input.set(this.engine.createInput(this._preset(), this._size(), freshSeed()));
    this.rebuild(true);
  }

  setCustom(values: readonly number[]): void {
    const clean = values.map((v) => Math.min(999, Math.max(0, Math.round(v)))).slice(0, MAX_SIZE);
    if (clean.length < 2) return;
    this._input.set(clean);
    this._size.set(clean.length);
    this.rebuild(true);
  }

  run(): void {
    this.rebuild(true);
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.generate(this._algorithm(), this._input()), autoplay);
  }
}
