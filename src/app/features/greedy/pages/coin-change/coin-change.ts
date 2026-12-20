import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CatalogService } from '../../../../core/services/catalog';
import { COIN_PRESETS } from '../../../../data/mocks/greedy';
import { CounterexampleDto } from '../../../../data/models/counterexample';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { CounterexampleCard } from '../../../../ui/counterexample-card/counterexample-card';
import { CoinPile } from '../../components/coin-pile/coin-pile';
import { InputPanel } from '../../components/input-panel/input-panel';
import { COIN_CODE } from '../../services/coin-engine';
import { CoinStore } from '../../state/coin-store';

@Component({
  selector: 'coin-change-page',
  imports: [VisualizerTemplate, InputPanel, ArrayCells, CoinPile, CounterexampleCard],
  providers: [CoinStore],
  templateUrl: './coin-change.html',
  styleUrl: './coin-change.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoinChangePage {
  protected readonly store = inject(CoinStore);

  constructor() {
    restoreShared((p) => this.store.restore(p));
  }

  /** "Watch it fail" input: coins where greedy is not optimal. */
  protected readonly counter = () => this.catalog.counterexample('greedy-coin');
  private readonly catalog = inject(CatalogService);

  protected loadCounter(c: CounterexampleDto): void {
    if (c.text !== undefined) this.store.apply(c.text, c.amount);
  }
  protected readonly code = COIN_CODE;
  protected readonly presets = COIN_PRESETS;
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Coin fits' },
    { state: 'compare', label: 'Too big' },
    { state: 'found', label: 'Taken' },
    { state: 'muted', label: 'Done with' },
  ];
}
