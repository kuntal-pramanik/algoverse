import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/**
 * "Predict the next step" question card. Presentational: options and the chosen answer come in,
 * the learner's choice and the request to continue go out.
 */
@Component({
  selector: 'predict-card',
  templateUrl: './predict-card.html',
  styleUrl: './predict-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PredictCard {
  readonly options = input.required<readonly string[]>();
  readonly answer = input.required<number>();
  /** Option the learner picked (undefined until they choose). */
  readonly chosen = input<number | undefined>(undefined);

  readonly choose = output<number>();
  readonly proceed = output<void>();

  protected readonly revealed = computed(() => this.chosen() !== undefined);
  protected readonly correct = computed(() => this.chosen() === this.answer());
}
