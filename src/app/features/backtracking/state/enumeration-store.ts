import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { BACKTRACKING_DEFAULTS } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { parseNumberList } from '../../../shared/random/seeded-random';
import { EnumerationMode, EnumerationState } from '../models/backtracking';
import { BacktrackingEngine, PSEUDOCODE } from '../services/backtracking-engine';

export const ENUM_LIMITS: Record<EnumerationMode, number> = { subsets: 5, permutations: 4 };

/** Page-scoped state for subsets / permutations. */
@Injectable()
export class EnumerationStore {
  private readonly engine = inject(BacktrackingEngine);
  readonly player = new StepPlayer<EnumerationState>();
  private readonly _mode = signal<EnumerationMode>('subsets');
  private readonly _items = signal<readonly number[]>(BACKTRACKING_DEFAULTS.subsetItems);
  readonly mode = this._mode.asReadonly();
  readonly items = this._items.asReadonly();
  readonly code = computed(() => PSEUDOCODE[this._mode()]);
  readonly view = computed(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  setMode(mode: EnumerationMode): void {
    this._mode.set(mode);
    if (this._items().length > ENUM_LIMITS[mode])
      this._items.set(this._items().slice(0, ENUM_LIMITS[mode]));
    this.rebuild(false);
  }

  setItems(text: string): string | null {
    const items = parseNumberList(text, 20);
    const max = ENUM_LIMITS[this._mode()];
    if (items.length < 1) return 'Enter at least one number, e.g. 1, 2, 3.';
    if (items.length > max)
      return `Use at most ${max} elements for ${this._mode()} – the tree doubles (or multiplies) with every extra element.`;
    if (new Set(items).size !== items.length) return 'Elements must be different from each other.';
    if (items.some((x) => x < 0 || x > 99)) return 'Use numbers from 0 to 99.';
    this._items.set(items);
    this.rebuild(true);
    return null;
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.enumerate(this._mode(), this._items()), autoplay);
  }
}
