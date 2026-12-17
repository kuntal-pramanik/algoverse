import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { freshSeed } from '../../../shared/random/seeded-random';
import { InputPreset, SortState } from '../models/sorting';
import { SANDBOX_EXAMPLES, SandboxResult } from '../services/sandbox-exec';
import { SandboxEngine } from '../services/sandbox-engine';
import { SandboxRunner } from '../services/sandbox-runner';
import { SortingEngine } from '../services/sorting-engine';

export const MIN_SANDBOX_SIZE = 4;
export const MAX_SANDBOX_SIZE = 24;
/** Longest accepted function body. */
export const MAX_SANDBOX_CODE = 4000;

/** Page-scoped state for the "write your own sort" sandbox. */
@Injectable()
export class SandboxStore {
  private readonly sorting = inject(SortingEngine);
  private readonly engine = inject(SandboxEngine);
  private readonly runner = inject(SandboxRunner);

  readonly player = new StepPlayer<SortState>();

  private readonly _code = signal(SANDBOX_EXAMPLES[0].code);
  private readonly _preset = signal<InputPreset>('random');
  private readonly _size = signal(10);
  private readonly _input = signal<readonly number[]>(this.sorting.createInput('random', 10));
  private readonly _running = signal(false);
  private readonly _result = signal<SandboxResult | null>(null);
  private runId = 0;

  readonly code = this._code.asReadonly();
  readonly preset = this._preset.asReadonly();
  readonly size = this._size.asReadonly();
  readonly input = this._input.asReadonly();
  readonly running = this._running.asReadonly();
  readonly result = this._result.asReadonly();
  readonly max = computed(() => Math.max(1, ...this._input()));
  readonly view = computed<SortState>(
    () => this.player.current()?.state ?? this.engine.idle(this._input()).state,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.player.load([this.engine.idle(this._input())]);
  }

  setCode(code: string): void {
    this._code.set(code.slice(0, MAX_SANDBOX_CODE));
  }

  setPreset(preset: InputPreset): void {
    this._preset.set(preset);
    this._input.set(this.sorting.createInput(preset, this._size(), freshSeed()));
    void this.run();
  }

  setSize(size: number): void {
    const n = Math.min(MAX_SANDBOX_SIZE, Math.max(MIN_SANDBOX_SIZE, Math.round(size)));
    this._size.set(n);
    this._input.set(this.sorting.createInput(this._preset(), n, freshSeed()));
    void this.run();
  }

  shuffle(): void {
    this._input.set(this.sorting.createInput(this._preset(), this._size(), freshSeed()));
    void this.run();
  }

  setCustom(values: readonly number[]): void {
    const clean = values
      .map((v) => Math.min(999, Math.max(0, Math.round(v))))
      .slice(0, MAX_SANDBOX_SIZE);
    if (clean.length < 2) return;
    this._input.set(clean);
    this._size.set(clean.length);
    void this.run();
  }

  /** Runs the current code on the current input in the isolated worker and animates it. */
  async run(): Promise<SandboxResult> {
    const id = ++this.runId;
    const values = this._input();
    this._running.set(true);
    const result = await this.runner.run(this._code(), values);
    // a newer run (or input change) wins
    if (id === this.runId) {
      this._running.set(false);
      this._result.set(result);
      this.player.load(this.engine.frames(values, result), true);
    }
    return result;
  }
}
