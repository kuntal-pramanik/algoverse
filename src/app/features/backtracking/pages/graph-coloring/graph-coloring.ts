import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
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

  protected applyColors(): void {
    this.error.set(this.store.setColors(this.mText()) ?? '');
  }

  protected applyCustom(): void {
    this.error.set(this.store.setCustom(this.edgesText()) ?? '');
  }
}
