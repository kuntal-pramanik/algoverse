import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ActivityState } from '../../models/greedy';

const ROW = 34;

/** Gantt-style timeline: one bar per activity, rows slide when sorted. */
@Component({
  selector: 'activity-timeline',
  templateUrl: './activity-timeline.html',
  styleUrl: './activity-timeline.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivityTimeline {
  readonly state = input.required<ActivityState>();

  protected readonly height = computed(() => this.state().activities.length * ROW);
  protected readonly ticks = computed(() => {
    const h = this.state().horizon;
    const step = h <= 16 ? 1 : h <= 32 ? 2 : 4;
    return Array.from({ length: Math.floor(h / step) + 1 }, (_, i) => ({
      t: i * step,
      pct: ((i * step) / h) * 100,
    }));
  });
  protected readonly bars = computed(() => {
    const { activities, horizon } = this.state();
    return [...activities]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((a) => ({
        ...a,
        cls: `vs-${a.state}`,
        left: (a.start / horizon) * 100,
        width: ((a.end - a.start) / horizon) * 100,
        y: a.row * ROW,
      }));
  });
  protected readonly marker = computed(() => {
    const { lastFinish, horizon } = this.state();
    return lastFinish === null ? null : { pct: (lastFinish / horizon) * 100, t: lastFinish };
  });
}
