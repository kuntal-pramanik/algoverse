import { Signal, computed, signal } from '@angular/core';
import { Frame } from './frame';

/** Delay between frames at 1x speed. */
export const BASE_DELAY_MS = 750;
export const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4, 8] as const;

/** Read/command surface consumed by the player controls UI. */
export interface PlaybackControls {
  readonly playing: Signal<boolean>;
  readonly index: Signal<number>;
  readonly total: Signal<number>;
  readonly speed: Signal<number>;
  toggle(): void;
  next(): void;
  prev(): void;
  first(): void;
  last(): void;
  seek(index: number): void;
  setSpeed(speed: number): void;
}

/** What page templates need: controls plus the current frame. */
export interface FramePlayer extends PlaybackControls {
  readonly current: Signal<Frame<unknown> | undefined>;
  readonly frames: Signal<readonly Frame<unknown>[]>;
  readonly transitionMs: Signal<number>;
  /** See {@link StepPlayer.setGate}. */
  setGate(gate: StepGate | null): void;
  /** See {@link StepPlayer.setHold}. */
  setHold(held: boolean): void;
}

/**
 * Returns true when moving forward from frame `index` must wait (e.g. an unanswered
 * "predict the next step" question). Playback pauses there and `next()` does nothing.
 */
export type StepGate = (index: number) => boolean;

/**
 * Signal based frame player. Owns no DOM and starts timers only on `play()`,
 * which keeps it SSR friendly.
 */
export class StepPlayer<S> implements FramePlayer {
  private readonly _frames = signal<readonly Frame<S>[]>([]);
  private readonly _index = signal(0);
  private readonly _playing = signal(false);
  private readonly _speed = signal(1);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private gate: StepGate | null = null;
  private held = false;
  /** A tick came while held: the next step is due as soon as the hold ends. */
  private due = false;

  readonly frames = this._frames.asReadonly();
  readonly index = this._index.asReadonly();
  readonly playing = this._playing.asReadonly();
  readonly speed = this._speed.asReadonly();
  readonly total = computed(() => this._frames().length);
  readonly current = computed<Frame<S> | undefined>(() => this._frames()[this._index()]);
  readonly atStart = computed(() => this._index() === 0);
  readonly atEnd = computed(() => this._index() >= this.total() - 1);
  readonly progress = computed(() => (this.total() > 1 ? this._index() / (this.total() - 1) : 1));
  /** Duration (ms) renderers should use for CSS transitions. */
  readonly transitionMs = computed(() =>
    Math.max(80, Math.round((BASE_DELAY_MS / this._speed()) * 0.8)),
  );

  load(frames: readonly Frame<S>[], autoplay = false): void {
    this.pause();
    this._frames.set(frames);
    this._index.set(0);
    if (autoplay && frames.length > 1) {
      this.play();
    }
  }

  /** Loads frames and jumps straight to the final one (no animation). */
  loadAtEnd(frames: readonly Frame<S>[]): void {
    this.pause();
    this._frames.set(frames);
    this._index.set(Math.max(0, frames.length - 1));
  }

  play(): void {
    if (this.total() <= 1) return;
    if (this.atEnd()) this._index.set(0);
    this._playing.set(true);
    this.schedule();
  }

  pause(): void {
    this._playing.set(false);
    this.due = false;
    this.clearTimer();
  }

  toggle(): void {
    if (this._playing()) {
      this.pause();
    } else {
      this.play();
    }
  }

  next(): void {
    this.pause();
    if (this.blocked()) return;
    this.seek(this._index() + 1);
  }

  /**
   * Installs a gate consulted before every forward step made by `next()` or playback.
   * Explicit jumps (`seek`, `last`, scrubbing) are the user's choice and are not gated.
   */
  setGate(gate: StepGate | null): void {
    this.gate = gate;
  }

  /**
   * Holds playback on the current step without pausing it (e.g. while the narration is still being
   * read aloud). A step that falls due meanwhile is taken as soon as the hold is released.
   */
  setHold(held: boolean): void {
    this.held = held;
    if (!held && this.due) {
      this.due = false;
      if (this._playing()) this.advance();
    }
  }

  prev(): void {
    this.pause();
    this.seek(this._index() - 1);
  }

  first(): void {
    this.pause();
    this.seek(0);
  }

  last(): void {
    this.pause();
    this.seek(this.total() - 1);
  }

  seek(index: number): void {
    const max = Math.max(0, this.total() - 1);
    this._index.set(Math.min(max, Math.max(0, Math.round(index))));
  }

  setSpeed(speed: number): void {
    this._speed.set(speed);
    if (this._playing()) {
      this.clearTimer();
      this.schedule();
    }
  }

  dispose(): void {
    this.pause();
  }

  private schedule(): void {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this._playing()) return;
      if (this.held) {
        this.due = true;
        return;
      }
      this.advance();
    }, BASE_DELAY_MS / this._speed());
  }

  /** One tick of playback: the next step, then the next tick (or the end). */
  private advance(): void {
    if (this.blocked()) {
      this.pause();
      return;
    }
    if (this._index() < this.total() - 1) {
      this._index.update((i) => i + 1);
      if (this._index() < this.total() - 1 && !this.blocked()) {
        this.schedule();
        return;
      }
    }
    this.pause();
  }

  private blocked(): boolean {
    return this.gate?.(this._index()) ?? false;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
