import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { DP_DEFAULT_INPUT, DP_EDIT_DISTANCE_STRINGS, DP_LPS_STRING } from '../../../data/mocks/dp';
import { StepPlayer } from '../../../shared/player/step-player';
import { DP_ALGORITHMS, DpAlgorithmId, DpInput, DpState } from '../models/dp';
import { DpEngine } from '../services/dp-engine';

const defaults = (): Record<DpAlgorithmId, DpInput> => {
  const base: DpInput = DP_DEFAULT_INPUT;
  const map = {} as Record<DpAlgorithmId, DpInput>;
  for (const id of DP_ALGORITHMS) map[id] = base;
  map['edit-distance'] = { ...base, ...DP_EDIT_DISTANCE_STRINGS };
  map.lps = { ...base, ...DP_LPS_STRING };
  return map;
};

/** Page-scoped state for the dynamic-programming visualizer. */
@Injectable()
export class DpStore {
  private readonly engine = inject(DpEngine);
  readonly player = new StepPlayer<DpState>();

  private readonly _algorithm = signal<DpAlgorithmId>('fibonacci');
  private readonly _inputs = signal<Record<DpAlgorithmId, DpInput>>(defaults());

  readonly algorithm = this._algorithm.asReadonly();
  readonly input = computed(() => this._inputs()[this._algorithm()]);
  readonly info = computed(() => this.engine.info(this._algorithm()));
  readonly view = computed<DpState>(() => this.player.current()?.state ?? { table: [] });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  selectAlgorithm(id: DpAlgorithmId): void {
    if (id === this._algorithm()) return;
    this._algorithm.set(id);
    this.rebuild(false);
  }

  apply(input: DpInput): void {
    this._inputs.update((all) => ({ ...all, [this._algorithm()]: input }));
    this.rebuild(true);
  }

  reset(): void {
    const fresh = defaults()[this._algorithm()];
    this._inputs.update((all) => ({ ...all, [this._algorithm()]: fresh }));
    this.rebuild(false);
  }

  run(): void {
    this.rebuild(true);
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.generate(this._algorithm(), this.input()), autoplay);
  }
}
