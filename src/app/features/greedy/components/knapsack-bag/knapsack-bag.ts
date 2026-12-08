import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { KnapsackState } from '../../models/greedy';
import { fmt } from '../../services/knapsack-engine';

const ROW = 52;
const HUES = [262, 190, 152, 38, 330, 210, 100, 12, 280, 60];

/** Item list (slides when sorted by ratio) next to a bag gauge that fills up. */
@Component({
  selector: 'knapsack-bag',
  templateUrl: './knapsack-bag.html',
  styleUrl: './knapsack-bag.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KnapsackBag {
  readonly state = input.required<KnapsackState>();

  private readonly hue = computed(() => {
    const ids = [...this.state().items.map((i) => i.id)].sort();
    return new Map(ids.map((id, k) => [id, HUES[k % HUES.length]]));
  });

  protected readonly listHeight = computed(() => this.state().items.length * ROW);

  protected readonly rows = computed(() =>
    this.state()
      .items.map((it, pos) => ({
        ...it,
        y: pos * ROW,
        cls: `vs-${it.state}`,
        hue: this.hue().get(it.id) ?? 262,
        ratioText: it.ratio === null ? '?' : fmt(it.ratio),
        takenPct: Math.round(it.taken * 100),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );

  /** Bag segments in the order the items were put in (state order = ratio order once sorted). */
  protected readonly segments = computed(() => {
    const s = this.state();
    return s.items
      .filter((it) => it.taken > 0)
      .map((it) => ({
        id: it.id,
        hue: this.hue().get(it.id) ?? 262,
        pct: ((it.taken * it.weight) / s.capacity) * 100,
        label: it.taken < 1 ? `${fmt(it.taken * it.weight)} of ${it.id}` : it.id,
      }));
  });

  protected readonly fill = computed(() => {
    const s = this.state();
    return {
      used: fmt(s.capacity - s.remaining),
      pct: ((s.capacity - s.remaining) / s.capacity) * 100,
    };
  });
  protected readonly total = computed(() => fmt(this.state().total));
}
