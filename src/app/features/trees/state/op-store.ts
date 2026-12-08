import { DestroyRef, Signal, WritableSignal, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { OpResult, TreeState } from '../models/tree';

/**
 * Shared behaviour of every tree page store: holds the model, the pseudocode of
 * the last operation, a validation message and the frame player.
 * The model is updated to the final state immediately; the canvas plays the frames.
 */
export abstract class TreeOpStore<M> {
  readonly player = new StepPlayer<TreeState>();
  protected readonly _model: WritableSignal<M>;
  private readonly _code = signal<readonly string[]>([]);
  private readonly _error = signal('');

  readonly model: Signal<M>;
  readonly code = this._code.asReadonly();
  readonly error = this._error.asReadonly();
  /** What the canvas draws: the current frame or the resting model. */
  readonly view = computed<TreeState>(
    () => this.player.current()?.state ?? this.render(this._model()),
  );

  constructor(initial: M, initialCode: readonly string[]) {
    this._model = signal(initial);
    this.model = this._model.asReadonly();
    this._code.set(initialCode);
    inject(DestroyRef).onDestroy(() => this.player.dispose());
  }

  protected abstract render(model: M): TreeState;

  protected apply(result: OpResult<M>, autoplay = true): void {
    this._model.set(result.model);
    this._code.set(result.code);
    this._error.set('');
    this.player.load(result.frames, autoplay);
  }

  /** Shows a friendly validation message; returns false for easy early-exit. */
  protected fail(message: string): false {
    this._error.set(message);
    return false;
  }

  clearError(): void {
    this._error.set('');
  }

  /** Parses an integer in [min, max] or reports a friendly error. */
  protected int(text: string, label: string, min = -999, max = 999): number | null {
    const t = text.trim();
    if (!t) {
      this.fail(`Please type a ${label} first.`);
      return null;
    }
    const n = Number(t);
    if (!Number.isInteger(n)) {
      this.fail(`"${t}" is not a whole number – try something like 42.`);
      return null;
    }
    if (n < min || n > max) {
      this.fail(`Keep the ${label} between ${min} and ${max}.`);
      return null;
    }
    return n;
  }

  /** Parses "5, 3 9" into integers with validation. */
  protected intList(
    text: string,
    minLen: number,
    maxLen: number,
    min = -999,
    max = 999,
  ): number[] | null {
    const parts = text.split(/[\s,;]+/).filter(Boolean);
    if (parts.length < minLen) {
      this.fail(
        `Enter at least ${minLen} number${minLen > 1 ? 's' : ''}, separated by commas – e.g. 5, 8, 6, 3.`,
      );
      return null;
    }
    if (parts.length > maxLen) {
      this.fail(`At most ${maxLen} numbers fit on screen – you entered ${parts.length}.`);
      return null;
    }
    const bad = parts.find((p) => !Number.isInteger(Number(p)));
    if (bad !== undefined) {
      this.fail(`"${bad}" is not a whole number.`);
      return null;
    }
    const nums = parts.map(Number);
    if (nums.some((n) => n < min || n > max)) {
      this.fail(`Keep every value between ${min} and ${max}.`);
      return null;
    }
    return nums;
  }
}
