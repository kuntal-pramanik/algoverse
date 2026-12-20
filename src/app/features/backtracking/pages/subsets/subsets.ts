import {
  ChangeDetectionStrategy,
  Component,
  inject,
  linkedSignal,
  signal,
  computed,
} from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { EnumerationMode } from '../../models/backtracking';
import { ENUM_LIMITS, EnumerationStore } from '../../state/enumeration-store';

@Component({
  selector: 'subsets-page',
  imports: [VisualizerTemplate, GraphCanvas, ArrayCells, SegmentedControl],
  providers: [EnumerationStore],
  templateUrl: './subsets.html',
  styleUrl: './subsets.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubsetsPage {
  protected readonly store = inject(EnumerationStore);
  protected readonly share = computed(() => ({
    mode: this.store.mode(),
    items: this.store.items().join(','),
  }));
  protected readonly limits = ENUM_LIMITS;
  protected readonly text = linkedSignal(() => this.store.items().join(', '));
  protected readonly error = signal('');
  protected readonly modes: SegmentOption<EnumerationMode>[] = [
    { id: 'subsets', label: 'Subsets (include / exclude)' },
    { id: 'permutations', label: 'Permutations (choose / un-choose)' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Current call' },
    { state: 'frontier', label: 'On the call stack' },
    { state: 'visited', label: 'Fully explored' },
    { state: 'found', label: 'Leaf = one result' },
  ];

  constructor() {
    restoreShared((p) => {
      const mode = this.modes.find((m) => m.id === p['mode'])?.id;
      if (mode) this.store.setMode(mode);
      if (p['items']) this.error.set(this.store.setItems(p['items']) ?? '');
    });
  }

  protected setMode(mode: EnumerationMode): void {
    this.error.set('');
    this.store.setMode(mode);
  }

  protected apply(): void {
    this.error.set(this.store.setItems(this.text()) ?? '');
  }
}
