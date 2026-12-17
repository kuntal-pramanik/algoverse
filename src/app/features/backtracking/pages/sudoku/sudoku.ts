import {
  ChangeDetectionStrategy,
  Component,
  inject,
  linkedSignal,
  signal,
  computed,
} from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { MatrixGrid } from '../../../../ui/matrix-grid/matrix-grid';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { SudokuPresetId } from '../../models/backtracking';
import { PSEUDOCODE } from '../../services/backtracking-engine';
import { SudokuStore } from '../../state/sudoku-store';

@Component({
  selector: 'sudoku-page',
  imports: [VisualizerTemplate, MatrixGrid, SegmentedControl],
  providers: [SudokuStore],
  templateUrl: './sudoku.html',
  styleUrl: './sudoku.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SudokuPage {
  protected readonly store = inject(SudokuStore);
  protected readonly share = computed(() => ({
    puzzle: this.store.text().replace(/[\s|]/g, ''),
  }));
  protected readonly code = PSEUDOCODE.sudoku;
  protected readonly text = linkedSignal(() => this.store.text());
  protected readonly error = signal('');
  protected readonly presets: SegmentOption<SudokuPresetId | 'custom'>[] = [
    { id: 'easy', label: 'Easy' },
    { id: 'medium', label: 'Medium' },
    { id: 'custom', label: 'Custom' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'visited', label: 'Given clue' },
    { state: 'active', label: 'Digit just written' },
    { state: 'found', label: 'Filled (may change)' },
    { state: 'removed', label: 'Dead end → backtrack' },
    { state: 'sorted', label: 'Solved' },
  ];

  constructor() {
    restoreShared((p) => {
      if (p['puzzle']) this.error.set(this.store.setCustom(p['puzzle']) ?? '');
    });
  }

  protected choose(id: SudokuPresetId | 'custom'): void {
    this.error.set('');
    if (id !== 'custom') this.store.loadPreset(id);
  }

  protected solve(): void {
    this.error.set(this.store.setCustom(this.text()) ?? '');
  }
}
