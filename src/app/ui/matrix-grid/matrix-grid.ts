import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { VisualState } from '../../shared/visual/visual-state';

export interface MatrixCell {
  readonly value: string | number;
  readonly state?: VisualState;
  /** Tiny secondary text (e.g. arrow for the chosen DP transition). */
  readonly sub?: string;
}

export interface CellRef {
  readonly row: number;
  readonly col: number;
}

/** Table / board renderer for DP tables, chess boards and pathfinding grids. */
@Component({
  selector: 'matrix-grid',
  templateUrl: './matrix-grid.html',
  styleUrl: './matrix-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.--size]': 'cellSize() + "px"',
    '[style.--gap]': 'gap() + "px"',
    '(window:pointerup)': 'pressed.set(false)',
  },
})
export class MatrixGrid {
  readonly rows = input.required<readonly (readonly MatrixCell[])[]>();
  readonly rowHeaders = input<readonly string[] | undefined>(undefined);
  readonly colHeaders = input<readonly string[] | undefined>(undefined);
  readonly cellSize = input(44);
  readonly gap = input(4);
  /** Board look (alternating squares) instead of table look. */
  readonly checker = input(false);
  readonly interactive = input(false);
  readonly cellClick = output<CellRef>();
  /** Fires on press and while dragging over cells (for drawing walls). */
  readonly cellPaint = output<CellRef>();

  protected readonly pressed = signal(false);
  protected readonly cols = computed(() => this.rows()[0]?.length ?? 0);
  protected readonly template = computed(
    () => `${this.rowHeaders() ? 'auto ' : ''}repeat(${this.cols()}, var(--size))`,
  );
  protected readonly placed = computed(() =>
    this.rows().map((row) => row.map((cell) => ({ cell, cls: `vs-${cell.state ?? 'default'}` }))),
  );

  protected down(row: number, col: number, event: PointerEvent): void {
    if (!this.interactive()) return;
    event.preventDefault();
    this.pressed.set(true);
    this.cellClick.emit({ row, col });
    this.cellPaint.emit({ row, col });
  }

  protected enter(row: number, col: number): void {
    if (this.interactive() && this.pressed()) this.cellPaint.emit({ row, col });
  }
}
