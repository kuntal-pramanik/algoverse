import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { CellRef, MatrixGrid } from '../../../../ui/matrix-grid/matrix-grid';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { PATH_ALGORITHMS, PaintTool, PathAlgorithmId } from '../../models/pathfinding';
import { PathfindingStore } from '../../state/pathfinding-store';

@Component({
  selector: 'pathfinding-page',
  imports: [VisualizerTemplate, MatrixGrid, SegmentedControl],
  providers: [PathfindingStore],
  templateUrl: './pathfinding.html',
  styleUrl: './pathfinding.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathfindingPage {
  protected readonly store = inject(PathfindingStore);

  constructor() {
    restoreShared((p) => this.store.restore(p));
  }

  protected readonly algorithms: SegmentOption<PathAlgorithmId>[] = PATH_ALGORITHMS.map((a) => ({
    ...a,
  }));
  protected readonly tools: SegmentOption<PaintTool>[] = [
    { id: 'wall', label: '▦ Wall' },
    { id: 'weight', label: '5 Weight' },
    { id: 'erase', label: '⌫ Erase' },
    { id: 'start', label: '▶ Start' },
    { id: 'end', label: '★ End' },
  ];

  protected readonly legend: LegendItem[] = [
    { state: 'found', label: 'Start' },
    { state: 'pivot', label: 'End' },
    { state: 'wall', label: 'Wall' },
    { state: 'frontier', label: 'Frontier (to explore)' },
    { state: 'visited', label: 'Explored' },
    { state: 'compare', label: 'Explored from the end' },
    { state: 'active', label: 'Current' },
    { state: 'path', label: 'Final path' },
  ];

  protected onPaint(ref: CellRef): void {
    this.store.paint(ref.row, ref.col);
  }
}
