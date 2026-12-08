import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StackItemView, StackState } from '../../models/linear';

const ROW = 46;

/** Vertical stack of plates with a sliding `top` pointer and optional bracket scan strip. */
@Component({
  selector: 'stack-view',
  templateUrl: './stack-view.html',
  styleUrl: './stack-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--row]': '"' + ROW + 'px"' },
})
export class StackView {
  readonly items = input.required<readonly StackItemView[]>();
  readonly capacity = input.required<number>();
  readonly scan = input<StackState['scan']>(undefined);

  protected readonly row = ROW;
  protected readonly height = computed(() => this.capacity() * ROW);
  protected readonly slots = computed(() => Array.from({ length: this.capacity() }, (_, i) => i));
  protected readonly placed = computed(() =>
    this.items()
      .map((item, pos) => ({ item, pos, cls: `vs-${item.state ?? 'default'}` }))
      .sort((a, b) => a.item.id - b.item.id),
  );
  protected readonly top = computed(() => this.items().length - 1);
  protected readonly chars = computed(() => [...(this.scan()?.text ?? '')]);
}
