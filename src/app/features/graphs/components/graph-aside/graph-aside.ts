import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ArrayCells, CellDatum } from '../../../../ui/array-cells/array-cells';
import { GraphState } from '../../models/graph';

/** Shows the algorithm's helper structure (queue / stack / PQ / edge list), chips and the distance table. */
@Component({
  selector: 'graph-aside',
  imports: [ArrayCells],
  templateUrl: './graph-aside.html',
  styleUrl: './graph-aside.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphAside {
  readonly view = input.required<GraphState>();

  protected readonly cells = computed<CellDatum[]>(() =>
    this.view().structure.items.map((it) => ({
      id: it.id,
      value: it.value,
      caption: it.caption ?? '',
      state: it.state,
    })),
  );
}
