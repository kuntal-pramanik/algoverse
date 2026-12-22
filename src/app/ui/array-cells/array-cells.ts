import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VisualState } from '../../shared/visual/visual-state';

export interface CellDatum {
  /** Stable identity so moving values slide instead of re-rendering. */
  readonly id: number | string;
  readonly value: string | number;
  readonly state?: VisualState;
  /** Caption under the cell; defaults to the index. */
  readonly caption?: string;
  /** Faded placeholder (e.g. empty slot of a fixed-capacity buffer). */
  readonly empty?: boolean;
}

export interface CellPointer {
  readonly index: number;
  readonly label: string;
  readonly tone?: VisualState;
  /** Render the pointer above instead of below the cells. */
  readonly above?: boolean;
}

/** Row of boxes with index captions and labelled pointers (lo, hi, mid, top…). */
/** Width (px) of one caption character, and the caption line height. */
const CAPTION_CHAR = 6;
export const CAPTION_LINE = 13;
/** Values never get bigger than the rest of the interface's text. */
const MAX_FONT = 14;

@Component({
  selector: 'array-cells',
  templateUrl: './array-cells.html',
  styleUrl: './array-cells.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--cell]': 'size() + "px"', '[style.--gap]': 'gap() + "px"' },
})
export class ArrayCells {
  readonly cells = input.required<readonly CellDatum[]>();
  readonly pointers = input<readonly CellPointer[]>([]);
  readonly size = input(56);
  readonly gap = input(10);
  readonly showIndex = input(true);

  protected readonly captionLine = CAPTION_LINE;
  protected readonly count = computed(() => Math.max(1, this.cells().length));
  /** Cells get smaller on narrow screens, but not below this size (long values need more room). */
  protected readonly smallest = computed(() => {
    const longest = Math.max(1, ...this.cells().map((c) => String(c.value).length));
    return Math.min(this.size(), Math.max(34, longest * 5.2 + 12));
  });

  /**
   * Lines the captions under the cells need: a caption wider than a cell (`until 98 s`) wraps
   * onto a second line below it instead of running into the cell or its neighbours.
   */
  protected readonly captionLines = computed(() => {
    if (!this.showIndex()) return 0;
    const longest = Math.max(1, ...this.cells().map((c, i) => String(c.caption ?? i).length));
    return longest * CAPTION_CHAR > this.size() + this.gap() ? 2 : 1;
  });

  protected readonly placed = computed(() =>
    this.cells()
      .map((cell, pos) => ({
        cell,
        pos,
        cls: `vs-${cell.state ?? 'default'}`,
        font: this.fontSize(String(cell.value)),
      }))
      .sort((a, b) =>
        String(a.cell.id).localeCompare(String(b.cell.id), undefined, { numeric: true }),
      ),
  );

  /** Long values (more than about 4 characters) get smaller text so they still fit the box. */
  private fontSize(text: string): string | null {
    const chars = text.length * 0.61;
    const fits = (this.smallest() - 11) / chars;
    if (fits >= this.smallest() * 0.3) return null;
    // follows the real cell size, which depends on the screen (see the style sheet)
    return `clamp(8.5px, calc((var(--c) - 11px) / ${chars.toFixed(2)}), min(calc(var(--c) * 0.3), ${MAX_FONT}px))`;
  }

  /** Pointers sharing an index are stacked. */
  protected readonly placedPointers = computed(() => {
    const seen = new Map<string, number>();
    return this.pointers().map((p) => {
      const key = `${p.index}-${!!p.above}`;
      const level = seen.get(key) ?? 0;
      seen.set(key, level + 1);
      return { ...p, level, cls: `vs-${p.tone ?? 'active'}` };
    });
  });
  protected readonly hasAbove = computed(() => this.pointers().some((p) => p.above));
  protected readonly belowLevels = computed(() =>
    Math.max(
      0,
      ...this.placedPointers()
        .filter((p) => !p.above)
        .map((p) => p.level + 1),
    ),
  );
}
