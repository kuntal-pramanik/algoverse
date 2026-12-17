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
import { PUZZLE_CODE } from '../../services/puzzle-engine';
import { COMBO_LIMITS, CombinationStore } from '../../state/combination-store';

@Component({
  selector: 'combination-sum-page',
  imports: [VisualizerTemplate, GraphCanvas, ArrayCells],
  providers: [CombinationStore],
  templateUrl: './combination-sum.html',
  styleUrl: './combination-sum.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CombinationSumPage {
  protected readonly store = inject(CombinationStore);
  protected readonly share = computed(() => ({
    candidates: this.store.candidates().join(','),
    target: this.store.target(),
  }));
  protected readonly code = PUZZLE_CODE.combination;
  protected readonly L = COMBO_LIMITS;
  protected readonly candText = linkedSignal(() => this.store.candidates().join(', '));
  protected readonly targetText = linkedSignal(() => String(this.store.target()));
  protected readonly error = signal('');
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Current call' },
    { state: 'frontier', label: 'Path from the root' },
    { state: 'found', label: 'Sum reached (result)' },
    { state: 'removed', label: 'Pruned branch' },
    { state: 'visited', label: 'Explored' },
  ];

  constructor() {
    restoreShared((p) => {
      const candidates = p['candidates'] ?? this.candText();
      this.error.set(this.store.apply(candidates, p['target'] ?? this.targetText()) ?? '');
    });
  }

  protected apply(): void {
    this.error.set(this.store.apply(this.candText(), this.targetText()) ?? '');
  }
}
