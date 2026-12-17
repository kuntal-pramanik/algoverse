import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VisualState } from '../../shared/visual/visual-state';

export interface BarDatum {
  /** Stable identity – keeps the DOM node so moves animate. */
  readonly id: number;
  readonly value: number;
  readonly state?: VisualState;
  /** Optional caption under the bar (e.g. index or bucket). */
  readonly caption?: string;
}

/** Animated bar chart: bars slide horizontally when their position changes. */
@Component({
  selector: 'bar-chart',
  templateUrl: './bar-chart.html',
  styleUrl: './bar-chart.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--bar-h.px]': 'height()' },
})
export class BarChart {
  readonly bars = input.required<readonly BarDatum[]>();
  readonly height = input(300);
  readonly max = input<number | undefined>(undefined);
  readonly showValues = input(true);
  readonly showIndex = input(true);

  protected readonly count = computed(() => Math.max(1, this.bars().length));
  /** Value labels are drawn above the bars (only while they still fit). */
  protected readonly labelled = computed(() => this.showValues() && this.count() <= 40);
  protected readonly top = computed(
    () => this.max() ?? Math.max(1, ...this.bars().map((b) => Math.abs(b.value))),
  );

  /** Stable DOM order (by id) with the visual position attached. */
  protected readonly placed = computed(() => {
    const top = this.top();
    return this.bars()
      .map((bar, pos) => ({
        bar,
        pos,
        pct: Math.max(2, (Math.abs(bar.value) / top) * 100),
        cls: `vs-${bar.state ?? 'default'}`,
      }))
      .sort((a, b) => a.bar.id - b.bar.id);
  });
}
