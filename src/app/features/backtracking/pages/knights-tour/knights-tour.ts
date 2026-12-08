import { ChangeDetectionStrategy, Component, inject, linkedSignal, signal } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { MatrixGrid } from '../../../../ui/matrix-grid/matrix-grid';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { KnightStrategy } from '../../models/backtracking';
import { PUZZLE_CODE } from '../../services/puzzle-engine';
import { KNIGHT_MAX, KNIGHT_MIN, KNIGHT_PLAIN_MAX, KnightStore } from '../../state/knight-store';

@Component({
  selector: 'knights-tour-page',
  imports: [VisualizerTemplate, MatrixGrid, SegmentedControl],
  providers: [KnightStore],
  templateUrl: './knights-tour.html',
  styleUrl: './knights-tour.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KnightsTourPage {
  protected readonly store = inject(KnightStore);
  protected readonly code = PUZZLE_CODE.knight;
  protected readonly min = KNIGHT_MIN;
  protected readonly max = KNIGHT_MAX;
  protected readonly plainMax = KNIGHT_PLAIN_MAX;
  protected readonly nText = linkedSignal(() => String(this.store.n()));
  protected readonly error = signal('');
  protected readonly strategies: SegmentOption<KnightStrategy>[] = [
    { id: 'warnsdorff', label: "Warnsdorff's rule" },
    { id: 'plain', label: 'Plain backtracking' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Knight' },
    { state: 'visited', label: 'Visited (move number)' },
    { state: 'compare', label: 'Possible next jump (onward moves)' },
    { state: 'found', label: 'Completed tour' },
  ];

  protected setStrategy(s: KnightStrategy): void {
    this.error.set(this.store.configure(this.nText(), s) ?? '');
  }

  protected apply(): void {
    this.error.set(this.store.configure(this.nText(), this.store.strategy()) ?? '');
  }
}
