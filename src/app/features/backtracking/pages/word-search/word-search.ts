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
import { PUZZLE_CODE } from '../../services/puzzle-engine';
import { WORD_LIMITS, WordSearchStore } from '../../state/word-search-store';

@Component({
  selector: 'word-search-page',
  imports: [VisualizerTemplate, MatrixGrid],
  providers: [WordSearchStore],
  templateUrl: './word-search.html',
  styleUrl: './word-search.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WordSearchPage {
  protected readonly store = inject(WordSearchStore);
  protected readonly share = computed(() => ({
    board: this.store.board().join(' '),
    word: this.store.word(),
  }));
  protected readonly code = PUZZLE_CODE.wordSearch;
  protected readonly L = WORD_LIMITS;
  protected readonly boardText = linkedSignal(() => this.store.board().join(' '));
  protected readonly wordText = linkedSignal(() => this.store.word());
  protected readonly error = signal('');
  protected readonly samples = ['ABCCED', 'SEE', 'ABCB'];
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Current letter' },
    { state: 'frontier', label: 'Letters used so far (order)' },
    { state: 'compare', label: 'Start candidate' },
    { state: 'removed', label: 'Mismatch / dead end' },
    { state: 'found', label: 'Word found' },
  ];

  constructor() {
    restoreShared((p) => {
      const board = p['board'] ?? this.store.board().join(' ');
      this.error.set(this.store.apply(board, p['word'] ?? this.store.word()) ?? '');
    });
  }

  protected apply(): void {
    this.error.set(this.store.apply(this.boardText(), this.wordText()) ?? '');
  }

  protected sample(word: string): void {
    this.wordText.set(word);
    this.apply();
  }
}
