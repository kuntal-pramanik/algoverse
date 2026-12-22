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

/** Widest text column (px); longer text ends in "…" and shows in full on hover. */
const MAX_WIDE = 320;

/** Table / board renderer for DP tables, chess boards and pathfinding grids. */
@Component({
  selector: 'matrix-grid',
  templateUrl: './matrix-grid.html',
  styleUrl: './matrix-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.--full]': 'cellSize() + "px"',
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
  /** Cells may shrink to any size instead of scrolling (for grids with hardly any text). */
  readonly fit = input(false);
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
  /**
   * Width (px) of columns whose text does not fit a cell, by column; 0 for the others. Such a
   * column (a URL, a name) gets its own wider track instead of spilling over its neighbours.
   */
  protected readonly wide = computed(() => {
    const size = this.cellSize();
    const chars = (this.rowHeight() ?? size) * 0.32 * 0.62; // mono glyph at the cell's font size
    return Array.from({ length: this.cols() }, (_, c) => {
      const longest = Math.max(0, ...this.rows().map((r) => `${r[c]?.value ?? ''}`.length));
      // a little cramped text is fine in a cell; text that would run into the neighbours is not
      const text = longest * chars;
      return text > size * 1.5 && !this.fit() ? Math.min(MAX_WIDE, Math.ceil(text + 16)) : 0;
    });
  });
  /** Columns that share the room left (the cells that may shrink). */
  protected readonly narrowCols = computed(() => Math.max(1, this.wide().filter((w) => !w).length));
  protected readonly template = computed(() => {
    const head = this.rowHeaders() ? 'auto ' : '';
    const b = this.block();
    const tracks = Array.from({ length: this.cols() }, (_, c) => {
      const w = this.wide()[c];
      if (w) return `${w}px`;
      return b && this.blockStart(c) ? `calc(var(--size) + ${this.blockGap()}px)` : 'var(--size)';
    });
    return head + tracks.join(' ');
  });
  /** Cells get smaller on narrow screens, but not below this size. */
  protected readonly smallest = computed(() => {
    if (this.fit()) return 6;
    const wide = this.wide();
    const longest = Math.max(
      1,
      ...this.rows().flatMap((r) => r.filter((_, c) => !wide[c]).map((c) => `${c.value}`.length)),
    );
    return Math.min(this.cellSize(), Math.max(28, longest * 8 + 6));
  });
  /** Width that is not available for cells: padding, gaps, row headers and block gaps. */
  protected readonly taken = computed(() => {
    const cols = this.cols();
    const b = this.block();
    const head = this.rowHeaders();
    return (
      8 +
      (cols - 1) * this.gap() +
      (head ? Math.max(0, ...head.map((h) => h.length)) * 7 + 13 + this.gap() : 0) +
      (b ? Math.ceil(cols / b - 1) * this.blockGap() : 0) +
      this.wide().reduce((sum, w) => sum + w, 0)
    );
  });
  protected readonly placed = computed(() =>
    this.rows().map((row, r) =>
      row.map((cell, c) => {
        let cls = `vs-${cell.state ?? 'default'}`;
        if (this.wide()[c]) cls += ' wide';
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
