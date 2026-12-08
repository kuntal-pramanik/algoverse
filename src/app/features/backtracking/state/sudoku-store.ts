import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { SUDOKU_PUZZLES } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { SudokuPresetId, SudokuState } from '../models/backtracking';
import { BacktrackingEngine, parseSudoku } from '../services/backtracking-engine';

/** Page-scoped state for the sudoku solver. */
@Injectable()
export class SudokuStore {
  private readonly engine = inject(BacktrackingEngine);
  readonly player = new StepPlayer<SudokuState>();
  private readonly _preset = signal<SudokuPresetId | 'custom'>('easy');
  private readonly _text = signal(SUDOKU_PUZZLES.easy.join('\n'));
  readonly preset = this._preset.asReadonly();
  readonly text = this._text.asReadonly();
  readonly view = computed(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.load(false);
  }

  loadPreset(id: SudokuPresetId): void {
    this._preset.set(id);
    this._text.set(SUDOKU_PUZZLES[id].join('\n'));
    this.load(false);
  }

  /** Validates and solves a user puzzle; returns an error message or null. */
  setCustom(text: string): string | null {
    const { error } = parseSudoku(text);
    if (error) return error;
    this._preset.set('custom');
    this._text.set(text);
    this.load(true);
    return null;
  }

  private load(autoplay: boolean): void {
    const { grid } = parseSudoku(this._text());
    if (grid) this.player.load(this.engine.sudoku(grid), autoplay);
  }
}
