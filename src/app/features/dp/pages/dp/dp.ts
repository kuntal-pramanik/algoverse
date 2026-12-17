import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { CatalogService } from '../../../../core/services/catalog';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { MatrixGrid } from '../../../../ui/matrix-grid/matrix-grid';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { DpInputForm } from '../../components/dp-input/dp-input';
import { DP_ALGORITHMS, DpAlgorithmId, DpApproach } from '../../models/dp';
import { DpStore } from '../../state/dp-store';

const SHORT: Record<DpAlgorithmId, string> = {
  fibonacci: 'Fibonacci',
  lcs: 'LCS',
  knapsack: '0/1 Knapsack',
  'edit-distance': 'Edit distance',
  'coin-change': 'Coin change',
  lis: 'LIS',
  'matrix-chain': 'Matrix chain',
  'rod-cutting': 'Rod cutting',
  'subset-sum': 'Subset sum',
  'min-path-sum': 'Min path sum',
  lps: 'Palindromic subseq.',
  'word-break': 'Word break',
};

@Component({
  selector: 'dp-page',
  imports: [VisualizerTemplate, MatrixGrid, SegmentedControl, DpInputForm],
  providers: [DpStore],
  templateUrl: './dp.html',
  styleUrl: './dp.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DpPage {
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  protected readonly store = inject(DpStore);

  /** Route param `:algo`. */
  readonly algo = input<string>('fibonacci');

  protected readonly options: SegmentOption<DpAlgorithmId>[] = DP_ALGORITHMS.map((id) => ({
    id,
    label: SHORT[id] ?? this.catalog.byId(id)?.title ?? id,
  }));

  protected readonly approaches: SegmentOption<DpApproach>[] = [
    { id: 'table', label: 'Table (bottom-up)' },
    { id: 'memo', label: 'Recursion + memo (top-down)' },
  ];

  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Computing' },
    { state: 'compare', label: 'Depends on' },
    { state: 'visited', label: 'Base case / input' },
    { state: 'path', label: 'Backtrack path' },
    { state: 'found', label: 'Chosen' },
  ];

  constructor() {
    effect(() => {
      const id = this.algo() as DpAlgorithmId;
      if (DP_ALGORITHMS.includes(id)) this.store.selectAlgorithm(id);
    });
    restoreShared((p) => this.store.restore(p));
  }

  protected choose(id: DpAlgorithmId): void {
    void this.router.navigate(['/dp', id]);
  }
}
