import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VisualState } from '../../shared/visual/visual-state';

/** Horizontal bar from `from` to `to` on its own row of a number line. */
export interface SpanDatum {
  readonly id: string;
  readonly label: string;
  readonly from: number;
  readonly to: number;
  readonly state?: VisualState;
  /** Index into the chart's `rows`; only used when those are given. */
  readonly row?: number;
}

/** Narrower bars (in % of the chart) hide their label when they share a row. */
const LABEL_WIDTH = 5;

/**
 * Intervals on a shared number line: one row each, or grouped into named `rows` so that one row can
 * hold several bars (a Gantt chart).
 */
@Component({
  selector: 'span-chart',
  templateUrl: './span-chart.html',
  styleUrl: './span-chart.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpanChart {
  readonly spans = input.required<readonly SpanDatum[]>();
  readonly min = input(0);
  readonly max = input.required<number>();
  readonly rows = input<readonly string[]>();
  /** Draws a vertical line at this value, e.g. the current time. */
  readonly now = input<number>();

  private readonly range = computed(() => Math.max(1, this.max() - this.min()));
  protected readonly placed = computed(() =>
    this.spans().map((s) => ({
      s,
      cls: `vs-${s.state ?? 'default'}`,
      left: ((s.from - this.min()) / this.range()) * 100,
      width: Math.max(1.2, ((s.to - s.from) / this.range()) * 100),
    })),
  );
  protected readonly lanes = computed(() => {
    const rows = this.rows();
    if (!rows) return this.placed().map((p) => ({ id: p.s.id, name: '', bars: [p] }));
    return rows.map((name, row) => ({
      id: name,
      name,
      bars: this.placed()
        .filter((p) => p.s.row === row)
        .map((p) => (p.width < LABEL_WIDTH ? { ...p, s: { ...p.s, label: '' } } : p)),
    }));
  });
  protected readonly nowLeft = computed(() => {
    const now = this.now();
    return now === undefined ? null : ((now - this.min()) / this.range()) * 100;
  });
  protected readonly ticks = computed(() => {
    const step = Math.max(1, Math.ceil(this.range() / 8));
    const out: { at: number; left: number }[] = [];
    for (let v = this.min(); v <= this.max(); v += step)
      out.push({ at: v, left: ((v - this.min()) / this.range()) * 100 });
    return out;
  });
}
