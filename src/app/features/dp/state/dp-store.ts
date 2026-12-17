import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { DP_DEFAULT_INPUT, DP_EDIT_DISTANCE_STRINGS, DP_LPS_STRING } from '../../../data/mocks/dp';
import { StepPlayer } from '../../../shared/player/step-player';
import { DP_ALGORITHMS, DpAlgorithmId, DpApproach, DpInput, DpState } from '../models/dp';
import { DpEngine } from '../services/dp-engine';
import { DpMemoEngine, MEMO_INFO, hasMemo } from '../services/dp-memo-engine';
import { DP_FIELDS, parseDpInput, toRaw } from '../services/dp-parse';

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
  private readonly memo = inject(DpMemoEngine);
  readonly player = new StepPlayer<DpState>();

  private readonly _algorithm = signal<DpAlgorithmId>('fibonacci');
  private readonly _approach = signal<DpApproach>('table');
  private readonly _inputs = signal<Record<DpAlgorithmId, DpInput>>(defaults());

  readonly algorithm = this._algorithm.asReadonly();
  readonly input = computed(() => this._inputs()[this._algorithm()]);
  /** The current problem can also be solved top-down. */
  readonly canMemo = computed(() => hasMemo(this._algorithm()));
  readonly approach = computed<DpApproach>(() => (this.canMemo() ? this._approach() : 'table'));
  readonly info = computed(() => {
    const id = this._algorithm();
    return this.approach() === 'memo' && hasMemo(id) ? MEMO_INFO[id] : this.engine.info(id);
  });
  /** Query parameters that recreate this run. */
  readonly share = computed<Record<string, string>>(() => {
    const raw = toRaw(this.input());
    const out: Record<string, string> = {};
    for (const f of DP_FIELDS[this._algorithm()])
      out[f] = f === 'partition' ? (raw.partition ? '1' : '') : raw[f];
    if (this.approach() === 'memo') out['approach'] = 'memo';
    return out;
  });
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

  setApproach(approach: DpApproach): void {
    if (approach === this._approach()) return;
    this._approach.set(approach);
    this.rebuild(true);
  }

  /** Applies the parameters of a shared link; an invalid input is ignored. */
  restore(params: Readonly<Record<string, string | undefined>>): void {
    if (params['approach'] === 'memo') this.setApproach('memo');
    const raw: Record<string, string | boolean> = { ...toRaw(this.input()) };
    let any = false;
    for (const f of DP_FIELDS[this._algorithm()]) {
      if (f === 'partition') raw[f] = params[f] === '1';
      else if (params[f] !== undefined) {
        raw[f] = params[f];
        any = true;
      }
    }
    if (!any) return;
    const input = parseDpInput(
      this._algorithm(),
      this.input(),
      raw as unknown as ReturnType<typeof toRaw>,
      () => null,
    );
    if (input) this.apply(input);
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
    const id = this._algorithm();
    const frames =
      this.approach() === 'memo' && hasMemo(id)
        ? this.memo.generate(id, this.input())
        : this.engine.generate(id, this.input());
    this.player.load(frames, autoplay);
  }
}
