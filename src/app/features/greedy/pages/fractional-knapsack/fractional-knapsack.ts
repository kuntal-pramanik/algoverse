import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { KNAPSACK_PRESETS } from '../../../../data/mocks/greedy';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { KnapsackBag } from '../../components/knapsack-bag/knapsack-bag';
import { InputPanel } from '../../components/input-panel/input-panel';
import { KNAPSACK_CODE } from '../../services/knapsack-engine';
import { KnapsackStore } from '../../state/knapsack-store';

@Component({
  selector: 'fractional-knapsack-page',
  imports: [VisualizerTemplate, InputPanel, KnapsackBag],
  providers: [KnapsackStore],
  templateUrl: './fractional-knapsack.html',
  styleUrl: './fractional-knapsack.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FractionalKnapsackPage {
  protected readonly store = inject(KnapsackStore);

  constructor() {
    restoreShared((p) => this.store.restore(p));
  }

  protected readonly code = KNAPSACK_CODE;
  protected readonly presets = KNAPSACK_PRESETS;
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Computing ratio' },
    { state: 'compare', label: 'Does it fit?' },
    { state: 'found', label: 'Taken whole' },
    { state: 'path', label: 'Taken partly' },
    { state: 'muted', label: 'Left out' },
  ];
}
