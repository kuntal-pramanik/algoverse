import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { BarChart } from '../../../../ui/bar-chart/bar-chart';
import { Select, SelectOption } from '../../../../ui/select/select';
import { SortInput } from '../../components/sort-input/sort-input';
import { SORT_ALGORITHMS, SortAlgorithmId } from '../../models/sorting';
import { SortingRaceEngine } from '../../services/sorting-race-engine';
import { MAX_RACE_SIZE, MIN_RACE_SIZE, SortingRaceStore } from '../../state/sorting-race-store';

@Component({
  selector: 'sorting-race-page',
  imports: [VisualizerTemplate, BarChart, Select, SortInput],
  providers: [SortingRaceStore],
  templateUrl: './sorting-race.html',
  styleUrl: './sorting-race.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SortingRacePage {
  protected readonly store = inject(SortingRaceStore);
  private readonly race = inject(SortingRaceEngine);

  protected readonly minSize = MIN_RACE_SIZE;
  protected readonly maxSize = MAX_RACE_SIZE;
  protected readonly algorithms: SelectOption<SortAlgorithmId>[] = SORT_ALGORITHMS.map((id) => ({
    value: id,
    label: this.race.name(id),
  }));
  protected readonly legend: LegendItem[] = [
    { state: 'compare', label: 'Comparing' },
    { state: 'swap', label: 'Swap / write' },
    { state: 'pivot', label: 'Pivot / minimum' },
    { state: 'sorted', label: 'Sorted' },
  ];

  protected onLane(lane: 'left' | 'right', id: SortAlgorithmId | undefined): void {
    if (id) this.store.setLane(lane, id);
  }
}
