import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { CatalogService } from '../../../../core/services/catalog';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { BarChart } from '../../../../ui/bar-chart/bar-chart';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { SortInput } from '../../components/sort-input/sort-input';
import { SORT_ALGORITHMS, SortAlgorithmId } from '../../models/sorting';
import { SortingStore } from '../../state/sorting-store';

@Component({
  selector: 'sorting-page',
  imports: [VisualizerTemplate, BarChart, SegmentedControl, SortInput],
  providers: [SortingStore],
  templateUrl: './sorting.html',
  styleUrl: './sorting.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SortingPage {
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  protected readonly store = inject(SortingStore);

  /** Route param `:algo`. */
  readonly algo = input<string>('bubble');

  protected readonly options: SegmentOption<SortAlgorithmId>[] = SORT_ALGORITHMS.map((id) => ({
    id,
    label: (this.catalog.byRoute('sorting/' + id)?.title ?? id).replace(/ Sort.*$/, ''),
  }));

  protected readonly legend: LegendItem[] = [
    { state: 'compare', label: 'Comparing' },
    { state: 'swap', label: 'Swap / write' },
    { state: 'pivot', label: 'Pivot / minimum' },
    { state: 'active', label: 'Active' },
    { state: 'found', label: 'Merged / placed' },
    { state: 'sorted', label: 'Sorted' },
  ];

  constructor() {
    effect(() => {
      const id = this.algo() as SortAlgorithmId;
      if (SORT_ALGORITHMS.includes(id)) this.store.selectAlgorithm(id);
    });
  }

  protected choose(id: SortAlgorithmId): void {
    void this.router.navigate(['/sorting', id]);
  }
}
