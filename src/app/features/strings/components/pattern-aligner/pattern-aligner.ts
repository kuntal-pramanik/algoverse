import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CellDatum, CellPointer } from '../../../../ui/array-cells/array-cells';

/**
 * Text row with the pattern row underneath, translated to the current shift
 * so the pattern visibly slides along the text.
 */
@Component({
  selector: 'pattern-aligner',
  templateUrl: './pattern-aligner.html',
  styleUrl: './pattern-aligner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--cell]': 'size() + "px"', '[style.--gap]': 'gap() + "px"' },
})
export class PatternAligner {
  readonly text = input.required<readonly CellDatum[]>();
  readonly pattern = input.required<readonly CellDatum[]>();
  readonly shift = input(0);
  readonly pointers = input<readonly CellPointer[]>([]);
  readonly size = input(38);
  readonly gap = input(6);

  protected readonly step = computed(() => this.size() + this.gap());
  protected readonly width = computed(
    () => Math.max(1, this.text().length) * this.step() - this.gap(),
  );
  protected readonly offset = computed(() => this.shift() * this.step());
  protected readonly textCells = computed(() =>
    this.text().map((c) => ({ c, cls: `vs-${c.state ?? 'default'}` })),
  );
  protected readonly patternCells = computed(() =>
    this.pattern().map((c) => ({ c, cls: `vs-${c.state ?? 'default'}` })),
  );
  protected readonly placedPointers = computed(() =>
    this.pointers().map((p) => ({
      ...p,
      cls: `vs-${p.tone ?? 'active'}`,
      x: p.index * this.step(),
    })),
  );
}
