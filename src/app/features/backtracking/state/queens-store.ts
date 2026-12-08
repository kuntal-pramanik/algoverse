import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { BACKTRACKING_DEFAULTS } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { QueensState } from '../models/backtracking';
import { BacktrackingEngine } from '../services/backtracking-engine';

export const QUEENS_MIN = 4;
export const QUEENS_MAX = 8;

/** Page-scoped state for N-Queens. */
@Injectable()
export class QueensStore {
  private readonly engine = inject(BacktrackingEngine);
  readonly player = new StepPlayer<QueensState>();
  private readonly _n = signal<number>(BACKTRACKING_DEFAULTS.queens);
  readonly n = this._n.asReadonly();
  readonly view = computed(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.player.load(this.engine.queens(this._n()));
  }

  /** Returns an error message, or null when applied. */
  setN(raw: string | number): string | null {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < QUEENS_MIN || n > QUEENS_MAX)
      return `Board size N must be a whole number from ${QUEENS_MIN} to ${QUEENS_MAX} (N = 2 and 3 have no solution; above 8 the search gets very long).`;
    this._n.set(n);
    this.player.load(this.engine.queens(n), true);
    return null;
  }
}
