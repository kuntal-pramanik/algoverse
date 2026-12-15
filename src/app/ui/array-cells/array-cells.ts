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

  protected readonly step = computed(() => this.size() + this.gap());
  protected readonly width = computed(
    () => Math.max(1, this.cells().length) * this.step() - this.gap(),
  );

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
  private fontSize(text: string): number | null {
    const fits = (this.size() - 11) / (text.length * 0.61);
    return fits < this.size() * 0.3 ? Math.max(8.5, fits) : null;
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
