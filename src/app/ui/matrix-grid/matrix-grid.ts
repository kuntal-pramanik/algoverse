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
    '[style.--row]': '(rowHeight() ?? cellSize()) + "px"',
    '[style.--gap]': 'gap() + "px"',
    '(window:pointerup)': 'pressed.set(false)',
  },
})
export class MatrixGrid {
  readonly rows = input.required<readonly (readonly MatrixCell[])[]>();
  readonly rowHeaders = input<readonly string[] | undefined>(undefined);
  readonly colHeaders = input<readonly string[] | undefined>(undefined);
  readonly cellSize = input(44);
  /** Row height for tables with wide text cells (defaults to square cells). */
  readonly rowHeight = input<number | undefined>(undefined);
  readonly gap = input(4);
  /** Board look (alternating squares) instead of table look. */
  readonly checker = input(false);
  readonly interactive = input(false);
  /**
   * Group cells into blocks of this many rows/columns (e.g. 3 for Sudoku boxes) with an extra
   * `blockGap` px between blocks. The space is built into the grid tracks, so every cell keeps
   * its full size and stays aligned.
   */
  readonly block = input<number | undefined>(undefined);
  readonly blockGap = input(6);
  readonly cellClick = output<CellRef>();
  /** Fires on press and while dragging over cells (for drawing walls). */
  readonly cellPaint = output<CellRef>();

  protected readonly pressed = signal(false);
  protected readonly cols = computed(() => this.rows()[0]?.length ?? 0);
  protected readonly template = computed(() => {
    const head = this.rowHeaders() ? 'auto ' : '';
    const b = this.block();
    if (!b) return `${head}repeat(${this.cols()}, var(--size))`;
    const tracks = Array.from({ length: this.cols() }, (_, c) =>
      this.blockStart(c) ? `calc(var(--size) + ${this.blockGap()}px)` : 'var(--size)',
    );
    return head + tracks.join(' ');
  });
  protected readonly placed = computed(() =>
    this.rows().map((row, r) =>
      row.map((cell, c) => {
        let cls = `vs-${cell.state ?? 'default'}`;
        if (this.blockStart(c)) cls += ' block-col';
        if (this.blockStart(r)) cls += ' block-row';
        return { cell, cls };
      }),
    ),
  );

  /** True for the first row/column of every block except the first one. */
  private blockStart(i: number): boolean {
    const b = this.block();
    return !!b && i > 0 && i % b === 0;
  }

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
