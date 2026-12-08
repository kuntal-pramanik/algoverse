import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { PUZZLE_DEFAULTS } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { parseNumberList } from '../../../shared/random/seeded-random';
import { EnumerationState } from '../models/backtracking';
import { PuzzleEngine } from '../services/puzzle-engine';

export const COMBO_LIMITS = { candidates: 4, min: 2, max: 12, target: [1, 14] } as const;

/** Page-scoped state for combination sum. */
@Injectable()
export class CombinationStore {
  private readonly engine = inject(PuzzleEngine);
  readonly player = new StepPlayer<EnumerationState>();
  private readonly _candidates = signal<readonly number[]>(PUZZLE_DEFAULTS.combination.candidates);
  private readonly _target = signal<number>(PUZZLE_DEFAULTS.combination.target);
  readonly candidates = this._candidates.asReadonly();
  readonly target = this._target.asReadonly();
  readonly view = computed<EnumerationState | undefined>(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  /** Returns an error message, or null when applied. */
  apply(candidatesText: string, targetRaw: string | number): string | null {
    const L = COMBO_LIMITS;
    const cand = [...new Set(parseNumberList(candidatesText, 20))];
    const target = Number(targetRaw);
    if (!cand.length) return 'Enter at least one candidate, e.g. 2, 3, 5.';
    if (cand.length > L.candidates)
      return `Use at most ${L.candidates} different candidates so the tree fits on screen.`;
    if (cand.some((c) => c < L.min || c > L.max))
      return `Candidates must be between ${L.min} and ${L.max} (1 would make the tree explode).`;
    if (!Number.isInteger(target) || target < L.target[0] || target > L.target[1])
      return `Target must be a whole number from ${L.target[0]} to ${L.target[1]}.`;
    this._candidates.set(cand);
    this._target.set(target);
    this.rebuild(true);
    return null;
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.combinationSum(this._candidates(), this._target()), autoplay);
  }
}
