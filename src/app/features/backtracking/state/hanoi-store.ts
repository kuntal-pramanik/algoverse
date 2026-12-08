import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { BACKTRACKING_DEFAULTS } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { HanoiState } from '../models/backtracking';
import { BacktrackingEngine } from '../services/backtracking-engine';

export const HANOI_MAX = 7;

/** Page-scoped state for Tower of Hanoi. */
@Injectable()
export class HanoiStore {
  private readonly engine = inject(BacktrackingEngine);
  readonly player = new StepPlayer<HanoiState>();
  private readonly _disks = signal<number>(BACKTRACKING_DEFAULTS.hanoiDisks);
  readonly disks = this._disks.asReadonly();
  readonly view = computed(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.player.load(this.engine.hanoi(this._disks()));
  }

  setDisks(raw: string | number): string | null {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > HANOI_MAX)
      return `Use 1 to ${HANOI_MAX} disks – 7 disks already need 127 moves (2⁷ − 1).`;
    this._disks.set(n);
    this.player.load(this.engine.hanoi(n), true);
    return null;
  }
}
