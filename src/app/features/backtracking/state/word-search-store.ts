import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { PUZZLE_DEFAULTS, WORD_SEARCH_BOARD } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { GridSearchState } from '../models/backtracking';
import { PuzzleEngine } from '../services/puzzle-engine';

export const WORD_LIMITS = { rows: 6, cols: 6, word: 8 } as const;

/** Page-scoped state for word search. */
@Injectable()
export class WordSearchStore {
  private readonly engine = inject(PuzzleEngine);
  readonly player = new StepPlayer<GridSearchState>();
  private readonly _board = signal<readonly string[]>(WORD_SEARCH_BOARD);
  private readonly _word = signal<string>(PUZZLE_DEFAULTS.word);
  readonly board = this._board.asReadonly();
  readonly word = this._word.asReadonly();
  readonly view = computed<GridSearchState | undefined>(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  /** Board rows separated by spaces, commas or ";". Returns an error message, or null when applied. */
  apply(boardText: string, wordRaw: string): string | null {
    const L = WORD_LIMITS;
    const rows = boardText
      .split(/[\s,;]+/)
      .map((r) => r.trim().toUpperCase())
      .filter(Boolean);
    const word = wordRaw.trim().toUpperCase();
    if (!rows.length) return 'Enter the grid rows, e.g. ABCE SFCS ADEE.';
    if (rows.some((r) => !/^[A-Z]+$/.test(r))) return 'Grid rows may only contain letters.';
    if (rows.some((r) => r.length !== rows[0].length))
      return 'Every row needs the same number of letters.';
    if (rows.length > L.rows || rows[0].length > L.cols)
      return `Keep the grid at most ${L.rows} × ${L.cols}.`;
    if (!/^[A-Z]+$/.test(word)) return 'The word may only contain letters.';
    if (word.length > L.word) return `Keep the word to ${L.word} letters.`;
    this._board.set(rows);
    this._word.set(word);
    this.rebuild(true);
    return null;
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.wordSearch(this._board(), this._word()), autoplay);
  }
}
