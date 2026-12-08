import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { COIN_PRESETS } from '../../../../data/mocks/greedy';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { CoinPile } from '../../components/coin-pile/coin-pile';
import { InputPanel } from '../../components/input-panel/input-panel';
import { COIN_CODE } from '../../services/coin-engine';
import { CoinStore } from '../../state/coin-store';

@Component({
  selector: 'coin-change-page',
  imports: [VisualizerTemplate, InputPanel, ArrayCells, CoinPile],
  providers: [CoinStore],
  templateUrl: './coin-change.html',
  styleUrl: './coin-change.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoinChangePage {
  protected readonly store = inject(CoinStore);
  protected readonly code = COIN_CODE;
  protected readonly presets = COIN_PRESETS;
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Coin fits' },
    { state: 'compare', label: 'Too big' },
    { state: 'found', label: 'Taken' },
    { state: 'muted', label: 'Done with' },
  ];
}
