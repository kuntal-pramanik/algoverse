import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { PUZZLE_DEFAULTS } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { GridSearchState, KnightStrategy } from '../models/backtracking';
import { PuzzleEngine } from '../services/puzzle-engine';

export const KNIGHT_MIN = 5;
export const KNIGHT_MAX = 8;
/** Plain backtracking explodes on bigger boards. */
export const KNIGHT_PLAIN_MAX = 6;

/** Page-scoped state for the knight's tour. */
@Injectable()
export class KnightStore {
  private readonly engine = inject(PuzzleEngine);
  readonly player = new StepPlayer<GridSearchState>();
  private readonly _n = signal<number>(PUZZLE_DEFAULTS.knightSize);
  private readonly _strategy = signal<KnightStrategy>('warnsdorff');
  readonly n = this._n.asReadonly();
  readonly strategy = this._strategy.asReadonly();
  readonly view = computed<GridSearchState | undefined>(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  /** Returns an error message, or null when applied. */
  configure(nRaw: number | string, strategy: KnightStrategy): string | null {
    const n = Number(nRaw);
    if (!Number.isInteger(n) || n < KNIGHT_MIN || n > KNIGHT_MAX)
      return `Board size must be a whole number from ${KNIGHT_MIN} to ${KNIGHT_MAX} (smaller boards have no tour from the corner).`;
    if (strategy === 'plain' && n > KNIGHT_PLAIN_MAX)
      return `Plain backtracking is limited to ${KNIGHT_PLAIN_MAX}×${KNIGHT_PLAIN_MAX} – bigger boards need millions of steps. Use Warnsdorff ordering.`;
    this._n.set(n);
    this._strategy.set(strategy);
    this.rebuild(true);
    return null;
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.knightsTour(this._n(), this._strategy()), autoplay);
  }
}
