import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { COLOR_STATES, PUZZLE_CODE } from '../../services/puzzle-engine';
import { ColoringPresetId, ColoringStore } from '../../state/coloring-store';

type PresetChoice = Exclude<ColoringPresetId, 'custom'>;

@Component({
  selector: 'graph-coloring-page',
  imports: [VisualizerTemplate, GraphCanvas, SegmentedControl],
  providers: [ColoringStore],
  templateUrl: './graph-coloring.html',
  styleUrl: './graph-coloring.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphColoringPage {
  protected readonly store = inject(ColoringStore);
  protected readonly share = computed(() => ({
    colors: this.store.m(),
    graph: this.store.preset() === 'custom' ? '' : this.store.preset(),
    edges:
      this.store.preset() === 'custom'
        ? this.store
            .graph()
            .edges.map((e) => e.join('-'))
            .join(',')
        : '',
  }));
  protected readonly code = PUZZLE_CODE.coloring;
  protected readonly mText = linkedSignal(() => String(this.store.m()));
  protected readonly edgesText = signal('A-B, B-C, C-D, D-A, A-C, C-E, D-E');
  protected readonly error = signal('');
  protected readonly presets: SegmentOption<PresetChoice>[] = [
    { id: 'map', label: 'Map regions' },
    { id: 'wheel', label: 'Wheel (needs 4)' },
    { id: 'bipartite', label: 'Bipartite (needs 2)' },
  ];
  protected readonly presetValue = computed<PresetChoice>(() => {
    const p = this.store.preset();
    return p === 'custom' ? 'map' : p;
  });
  protected readonly legend = computed<LegendItem[]>(() => [
    ...COLOR_STATES.slice(0, this.store.m()).map((state, i) => ({
      state,
      label: `Colour ${i + 1}`,
    })),
    { state: 'removed', label: 'Conflicting neighbour' },
    { state: 'default', label: 'Not coloured yet' },
  ]);

  constructor() {
    restoreShared((p) => {
      const preset = this.presets.find((x) => x.id === p['graph'])?.id;
      let error: string | null = null;
      if (p['edges']) {
        this.edgesText.set(p['edges']);
        error = this.store.setCustom(p['edges']);
      } else if (preset) this.store.setPreset(preset);
      if (p['colors']) error = this.store.setColors(p['colors']) ?? error;
      this.error.set(error ?? '');
    });
  }

  protected applyColors(): void {
    this.error.set(this.store.setColors(this.mText()) ?? '');
  }

  protected applyCustom(): void {
    this.error.set(this.store.setCustom(this.edgesText()) ?? '');
  }
}
