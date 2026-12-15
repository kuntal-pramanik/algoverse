import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { GrowthChart, GrowthSeries } from '../../../../ui/growth-chart/growth-chart';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { Select, SelectOption } from '../../../../ui/select/select';
import {
  LAB_LABELS,
  LAB_STATES,
  LabAlgorithmId,
  LabFamily,
  LabMetric,
  LabScale,
  LabShape,
  METRIC_LABELS,
  SHAPE_LABELS,
  SIZE_PRESETS,
} from '../../models/complexity-lab';
import { ComplexityLabStore } from '../../state/complexity-lab-store';

@Component({
  selector: 'complexity-lab-page',
  imports: [VisualizerTemplate, GrowthChart, SegmentedControl, Select],
  providers: [ComplexityLabStore],
  templateUrl: './complexity-lab.html',
  styleUrl: './complexity-lab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComplexityLabPage {
  protected readonly store = inject(ComplexityLabStore);

  protected readonly sizesText = signal('');
  protected readonly error = signal('');

  protected readonly families: SegmentOption<LabFamily>[] = [
    { id: 'sorting', label: 'Sorting' },
    { id: 'searching', label: 'Searching' },
  ];
  protected readonly scales: SegmentOption<LabScale>[] = [
    { id: 'linear', label: 'Linear axes' },
    { id: 'log', label: 'Log–log axes' },
  ];
  protected readonly metrics: SelectOption<LabMetric>[] = (
    ['comparisons', 'writes', 'total'] as const
  ).map((value) => ({ value, label: METRIC_LABELS[value] }));
  protected readonly maxOptions: SelectOption<number>[] = SIZE_PRESETS.map((n) => ({
    value: n,
    label: `16 → ${n.toLocaleString('en-US')}`,
  }));

  protected readonly shapeOptions = computed<SelectOption<LabShape>[]>(() =>
    this.store.shapes().map((value) => ({ value, label: SHAPE_LABELS[value] })),
  );
  protected readonly toggles = computed(() =>
    this.store.available().map((id) => ({
      id,
      label: LAB_LABELS[id],
      cls: `vs-${LAB_STATES[id]}`,
      on: this.store.algorithms().includes(id),
    })),
  );
  protected readonly legend = computed<LegendItem[]>(() =>
    this.store.algorithms().map((id) => ({ state: LAB_STATES[id], label: LAB_LABELS[id] })),
  );
  protected readonly chartSeries = computed<GrowthSeries[]>(() =>
    this.store.view().series.map((s) => ({
      id: s.id,
      label: s.label,
      state: s.state,
      points: s.points.map((p) => ({ x: p.n, y: p.ops })),
    })),
  );
  protected readonly yLabel = computed(() => METRIC_LABELS[this.store.view().metric].toLowerCase());

  /** Rows of the results table: one per measured size, with the growth since the previous one. */
  protected readonly rows = computed(() => {
    const series = this.store.view().series;
    const count = Math.max(0, ...series.map((s) => s.points.length));
    return Array.from({ length: count }, (_, i) => ({
      n: series[0].points[i].n,
      cells: series.map((s) => {
        const now = s.points[i].ops;
        const before = i > 0 ? s.points[i - 1].ops : 0;
        return {
          id: s.id,
          value: Math.round(now).toLocaleString('en-US'),
          ratio: before > 0 ? `×${(now / before).toFixed(1)}` : '',
        };
      }),
    }));
  });

  constructor() {
    restoreShared((p) => {
      this.sizesText.set(p['sizes'] ?? '');
      this.error.set(this.store.restore(p));
    });
  }

  protected toggle(id: LabAlgorithmId): void {
    this.store.toggleAlgorithm(id);
  }

  protected onShape(shape: LabShape | undefined): void {
    if (shape) this.store.setShape(shape);
  }

  protected onMax(max: number | undefined): void {
    if (max) {
      this.sizesText.set('');
      this.error.set('');
      this.store.setMaxN(max);
    }
  }

  protected onMetric(metric: LabMetric | undefined): void {
    if (metric) this.store.setMetric(metric);
  }

  protected applySizes(): void {
    this.error.set(this.store.setCustomSizes(this.sizesText()));
  }
}
