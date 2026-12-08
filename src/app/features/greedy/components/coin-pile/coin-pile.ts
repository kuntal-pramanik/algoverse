import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CoinStack } from '../../models/greedy';

const MAX_DRAWN = 8;

/** Stacks of coins per denomination with a ×count badge. */
@Component({
  selector: 'coin-pile',
  templateUrl: './coin-pile.html',
  styleUrl: './coin-pile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoinPile {
  readonly pile = input.required<readonly CoinStack[]>();
  readonly title = input('');
  readonly tone = input<'brand' | 'gold'>('gold');

  protected readonly stacks = computed(() =>
    this.pile().map((s) => ({
      ...s,
      drawn: Array.from({ length: Math.min(MAX_DRAWN, s.count) }, (_, i) => i),
    })),
  );
  protected readonly total = computed(() => this.pile().reduce((n, s) => n + s.count, 0));
}
