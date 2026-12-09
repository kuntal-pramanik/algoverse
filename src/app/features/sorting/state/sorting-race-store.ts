import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { freshSeed } from '../../../shared/random/seeded-random';
import { InputPreset, RaceState, SortAlgorithmId } from '../models/sorting';
import { SortingEngine } from '../services/sorting-engine';
import { SortingRaceEngine } from '../services/sorting-race-engine';

export const MIN_RACE_SIZE = 4;
export const MAX_RACE_SIZE = 32;

/** Page-scoped state for the sorting race. */
@Injectable()
export class SortingRaceStore {
  private readonly sorting = inject(SortingEngine);
  private readonly engine = inject(SortingRaceEngine);

  readonly player = new StepPlayer<RaceState>();

  private readonly _left = signal<SortAlgorithmId>('bubble');
  private readonly _right = signal<SortAlgorithmId>('quick');
  private readonly _preset = signal<InputPreset>('random');
  private readonly _size = signal(16);
  private readonly _input = signal<readonly number[]>(this.sorting.createInput('random', 16));

  readonly left = this._left.asReadonly();
  readonly right = this._right.asReadonly();
  readonly preset = this._preset.asReadonly();
  readonly size = this._size.asReadonly();
  readonly input = this._input.asReadonly();
  readonly max = computed(() => Math.max(1, ...this._input()));

  /** Current race snapshot (frame 0 before anything has been played). */
  readonly view = computed<RaceState | undefined>(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  /** Picks the algorithm of one lane; choosing the other lane's algorithm swaps the lanes. */
  setLane(lane: 'left' | 'right', id: SortAlgorithmId): void {
    const [mine, other] = lane === 'left' ? [this._left, this._right] : [this._right, this._left];
    if (mine() === id) return;
    if (other() === id) other.set(mine());
    mine.set(id);
    this.rebuild(false);
  }

  setPreset(preset: InputPreset): void {
    this._preset.set(preset);
    this._input.set(this.sorting.createInput(preset, this._size(), freshSeed()));
    this.rebuild(false);
  }

  setSize(size: number): void {
    const n = Math.min(MAX_RACE_SIZE, Math.max(MIN_RACE_SIZE, Math.round(size)));
    this._size.set(n);
    this._input.set(this.sorting.createInput(this._preset(), n, freshSeed()));
    this.rebuild(false);
  }

  shuffle(): void {
    this._input.set(this.sorting.createInput(this._preset(), this._size(), freshSeed()));
    this.rebuild(true);
  }

  setCustom(values: readonly number[]): void {
    const clean = values
      .map((v) => Math.min(999, Math.max(0, Math.round(v))))
      .slice(0, MAX_RACE_SIZE);
    if (clean.length < 2) return;
    this._input.set(clean);
    this._size.set(clean.length);
    this.rebuild(true);
  }

  run(): void {
    this.rebuild(true);
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.race(this._left(), this._right(), this._input()), autoplay);
  }
}
