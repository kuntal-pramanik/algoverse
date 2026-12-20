import { DestroyRef, computed, inject, signal } from '@angular/core';
import { Frame } from '../../../shared/player/frame';
import { StepPlayer } from '../../../shared/player/step-player';
import { Parsed } from '../models/greedy';

export interface PlaybackConfig<I, S> {
  /** Default text input (must be valid). */
  readonly text: string;
  /** Default secondary number (capacity, amount…). */
  readonly number?: number;
  readonly parse: (text: string, num: number) => Parsed<I>;
  readonly generate: (input: I) => Frame<S>[];
  readonly initial: (input: I) => S;
}

/**
 * Shared shape of every greedy page store: user text (+ optional number) → parsed input →
 * frames on a page-scoped StepPlayer. Must be constructed in an injection context.
 */
export class PlaybackStore<I, S> {
  readonly player = new StepPlayer<S>();

  private readonly _text;
  private readonly _number;
  private readonly _input;
  private readonly _error = signal('');

  readonly text;
  readonly number;
  readonly input;
  /** Query parameters that recreate the current input. */
  readonly share;
  readonly error = this._error.asReadonly();
  /** What the canvas draws: the current frame or the untouched input. */
  readonly view;

  protected constructor(private readonly config: PlaybackConfig<I, S>) {
    const num = config.number ?? 0;
    const first = config.parse(config.text, num);
    if (!first.ok) throw new Error(`Invalid default input: ${first.error}`);
    this._text = signal(config.text);
    this._number = signal(num);
    this._input = signal<I>(first.value);
    this.text = this._text.asReadonly();
    this.number = this._number.asReadonly();
    this.input = this._input.asReadonly();
    this.share = computed((): Record<string, string | number> =>
      config.number === undefined
        ? { input: this._text() }
        : { input: this._text(), n: this._number() },
    );
    this.view = computed<S>(() => this.player.current()?.state ?? config.initial(this._input()));
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.player.load(config.generate(first.value));
  }

  /** Validates user input; on success replaces the input and plays from the start. */
  apply(text: string, num: number = this._number(), autoplay = true): boolean {
    const parsed = this.config.parse(text, num);
    if (!parsed.ok) {
      this._error.set(parsed.error);
      return false;
    }
    this._error.set('');
    this._text.set(text);
    this._number.set(num);
    this._input.set(parsed.value);
    this.player.load(this.config.generate(parsed.value), autoplay);
    return true;
  }

  /** Applies the parameters of a shared link (an invalid input shows the usual error). */
  restore(params: Readonly<Record<string, string | undefined>>): void {
    const { input, n } = params;
    if (input === undefined && n === undefined) return;
    this.apply(input ?? this.text(), n === undefined ? undefined : Number(n));
  }

  /** Replays the current input from the first frame. */
  run(): void {
    this.player.load(this.player.frames(), true);
  }
}
