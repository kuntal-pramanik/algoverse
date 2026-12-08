import { TestBed } from '@angular/core/testing';
import { SUDOKU_PUZZLES } from '../../../data/mocks/backtracking';
import { SudokuStore } from './sudoku-store';

describe('SudokuStore', () => {
  let store: SudokuStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SudokuStore] });
    store = TestBed.inject(SudokuStore);
  });
  afterEach(() => store.player.dispose());

  it('loads presets and validates custom puzzles', () => {
    expect(store.view()?.grid.length).toBe(9);
    store.loadPreset('medium');
    expect(store.preset()).toBe('medium');
    expect(store.setCustom('12345')).toContain('81');
    expect(store.setCustom(SUDOKU_PUZZLES.easy.join(''))).toBeNull();
    expect(store.preset()).toBe('custom');
    store.player.last();
    expect(store.view()?.solved).toBe(true);
  });
});
