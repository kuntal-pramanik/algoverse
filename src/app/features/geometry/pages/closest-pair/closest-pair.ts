import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { PointInput } from '../../components/point-input/point-input';
import { PointPlane } from '../../components/point-plane/point-plane';
import { GeometryStore } from '../../state/geometry-store';

@Component({
  selector: 'closest-pair-page',
  imports: [VisualizerTemplate, PointPlane, PointInput],
  providers: [GeometryStore],
  templateUrl: './closest-pair.html',
  styleUrl: './closest-pair.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClosestPairPage {
  protected readonly store = inject(GeometryStore);

  protected readonly legend: LegendItem[] = [
    { state: 'compare', label: 'Pair being measured' },
    { state: 'swap', label: 'New best pair' },
    { state: 'frontier', label: 'In the middle strip' },
    { state: 'found', label: 'Closest pair so far' },
    { state: 'muted', label: 'Outside the current half' },
  ];

  constructor() {
    this.store.setAlgorithm('closest');
  }
}
