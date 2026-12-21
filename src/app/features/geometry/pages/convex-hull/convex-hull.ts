import { ChangeDetectionStrategy, Component, inject, computed } from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { PointInput } from '../../components/point-input/point-input';
import { PointPlane } from '../../components/point-plane/point-plane';
import { HullMode } from '../../models/geometry';
import { GeometryStore } from '../../state/geometry-store';

@Component({
  selector: 'convex-hull-page',
  imports: [VisualizerTemplate, SegmentedControl, PointPlane, PointInput],
  providers: [GeometryStore],
  templateUrl: './convex-hull.html',
  styleUrl: './convex-hull.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConvexHullPage {
  protected readonly store = inject(GeometryStore);
  protected readonly share = computed(() => ({
    mode: this.mode(),
    points: this.store.shareText(),
  }));

  protected readonly modes: SegmentOption<HullMode>[] = [
    { id: 'graham', label: 'Graham scan' },
    { id: 'jarvis', label: 'Jarvis march' },
  ];

  protected readonly legend: LegendItem[] = [
    { state: 'pivot', label: 'Anchor point' },
    { state: 'active', label: 'On the stack / hull so far' },
    { state: 'compare', label: 'Being tested' },
    { state: 'swap', label: 'Better candidate' },
    { state: 'removed', label: 'Popped (right turn)' },
    { state: 'found', label: 'Final hull' },
    { state: 'muted', label: 'Inside' },
  ];

  constructor() {
    restoreShared((p) => {
      const mode = this.modes.find((m) => m.id === p['mode'])?.id;
      if (mode) this.store.setAlgorithm(mode);
      if (p['points']) this.store.applyText(p['points']);
    });
  }

  protected mode(): HullMode {
    const a = this.store.algorithm();
    return a === 'jarvis' ? 'jarvis' : 'graham';
  }
}
