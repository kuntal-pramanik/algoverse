import { DestroyRef, Signal, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { OpResult } from '../models/linear';

export interface OpLogEntry {
  readonly id: number;
  readonly label: string;
}

/**
 * Base for data-structure stores: the model jumps to the final state at once,
 * the player animates the frames, the canvas shows `current frame ?? model`.
 */
export abstract class OperationStore<M, S> {
  readonly player = new StepPlayer<S>();
  private readonly _model;
  private readonly _code = signal<readonly string[]>([]);
  private readonly _log = signal<readonly OpLogEntry[]>([]);
  private logId = 0;

  readonly model: Signal<M>;
  readonly code = this._code.asReadonly();
  readonly log = this._log.asReadonly();
  readonly view: Signal<S>;

  protected constructor(initial: M) {
    this._model = signal<M>(initial);
    this.model = this._model.asReadonly();
    this.view = computed(() => this.player.current()?.state ?? this.render(this._model()));
    inject(DestroyRef).onDestroy(() => this.player.dispose());
  }

  /** Draws a model when no animation frame is loaded. */
  protected abstract render(model: M): S;

  protected apply(label: string, result: OpResult<M, S>, autoplay = true): void {
    this._model.set(result.model);
    this._code.set(result.code);
    this.player.load(result.frames, autoplay);
    this._log.update((log) => [{ id: ++this.logId, label }, ...log].slice(0, 8));
  }

  /** Replace the model without animation (reset / mode switch). */
  protected reset(model: M, code: readonly string[] = []): void {
    this._model.set(model);
    this._code.set(code);
    this.player.load([]);
    this._log.set([]);
  }
}
