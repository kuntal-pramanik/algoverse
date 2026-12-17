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
import { PSEUDOCODE } from '../../services/backtracking-engine';
import { QUEENS_MAX, QUEENS_MIN, QueensStore } from '../../state/queens-store';

@Component({
  selector: 'n-queens-page',
  imports: [VisualizerTemplate, MatrixGrid],
  providers: [QueensStore],
  templateUrl: './n-queens.html',
  styleUrl: './n-queens.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NQueensPage {
  protected readonly store = inject(QueensStore);
  protected readonly share = computed(() => ({ n: this.store.n() }));
  protected readonly code = PSEUDOCODE.queens;
  protected readonly min = QUEENS_MIN;
  protected readonly max = QUEENS_MAX;
  protected readonly nText = linkedSignal(() => String(this.store.n()));
  protected readonly error = signal('');
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Queen placed' },
    { state: 'removed', label: 'Rejected / removed' },
    { state: 'swap', label: 'Attacking queen' },
    { state: 'found', label: 'Final solution' },
  ];

  constructor() {
    restoreShared((p) => {
      if (p['n']) this.error.set(this.store.setN(p['n']) ?? '');
    });
  }

  protected solve(): void {
    this.error.set(this.store.setN(this.nText()) ?? '');
  }
}
