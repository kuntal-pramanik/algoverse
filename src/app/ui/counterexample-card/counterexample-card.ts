import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** "Watch it fail" card: explains a trap input and offers to load it. Presentational. */
@Component({
  selector: 'counterexample-card',
  templateUrl: './counterexample-card.html',
  styleUrl: './counterexample-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CounterexampleCard {
  readonly title = input.required<string>();
  readonly why = input.required<string>();
  readonly loadInput = output<void>();
}
