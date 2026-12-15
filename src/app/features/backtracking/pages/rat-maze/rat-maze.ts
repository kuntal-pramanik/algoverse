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
import { freshSeed } from '../../../../shared/random/seeded-random';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { CellRef, MatrixGrid } from '../../../../ui/matrix-grid/matrix-grid';
import { PUZZLE_CODE } from '../../services/puzzle-engine';
import { MAZE_MAX, MAZE_MIN, MazePresetId, MazeStore } from '../../state/maze-store';

@Component({
  selector: 'rat-maze-page',
  imports: [VisualizerTemplate, MatrixGrid],
  providers: [MazeStore],
  templateUrl: './rat-maze.html',
  styleUrl: './rat-maze.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RatMazePage {
  protected readonly store = inject(MazeStore);
  protected readonly share = computed(() => ({ maze: this.store.text() }));
  protected readonly code = PUZZLE_CODE.ratMaze;
  protected readonly min = MAZE_MIN;
  protected readonly max = MAZE_MAX;
  protected readonly sizeText = linkedSignal(() => String(this.store.size()));
  protected readonly error = signal('');
  protected readonly presets: { id: MazePresetId; label: string }[] = [
    { id: 'classic', label: 'Classic 5×5' },
    { id: 'winding', label: 'Winding 6×6' },
    { id: 'blocked', label: 'No way out' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Rat (current cell)' },
    { state: 'frontier', label: 'Current path' },
    { state: 'compare', label: 'Next move tried' },
    { state: 'removed', label: 'Blocked / dead end' },
    { state: 'wall', label: 'Wall' },
    { state: 'path', label: 'Escape route' },
  ];

  constructor() {
    restoreShared((p) => {
      if (p['maze']) this.store.load(p['maze']);
    });
  }

  protected toggle(cell: CellRef): void {
    this.store.toggle(cell.row, cell.col);
  }

  protected random(): void {
    this.error.set(this.store.random(this.sizeText(), freshSeed()) ?? '');
  }
}
