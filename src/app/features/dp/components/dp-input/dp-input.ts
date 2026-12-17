import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { DpAlgorithmId, DpInput } from '../../models/dp';
import { DP_LIMITS, parseDpInput, toRaw } from '../../services/dp-parse';

/** Algorithm-specific input form with validation and friendly errors. */
@Component({
  selector: 'dp-input',
  templateUrl: './dp-input.html',
  styleUrl: './dp-input.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DpInputForm {
  readonly algorithm = input.required<DpAlgorithmId>();
  readonly value = input.required<DpInput>();
  readonly apply = output<DpInput>();
  readonly restoreDefaults = output<void>();

  protected readonly L = DP_LIMITS;
  private readonly raw = computed(() => toRaw(this.value()));
  protected readonly n = linkedSignal(() => this.raw().n);
  protected readonly a = linkedSignal(() => this.raw().a);
  protected readonly b = linkedSignal(() => this.raw().b);
  protected readonly weights = linkedSignal(() => this.raw().weights);
  protected readonly values = linkedSignal(() => this.raw().values);
  protected readonly capacity = linkedSignal(() => this.raw().capacity);
  protected readonly coins = linkedSignal(() => this.raw().coins);
  protected readonly amount = linkedSignal(() => this.raw().amount);
  protected readonly seq = linkedSignal(() => this.raw().seq);
  protected readonly dims = linkedSignal(() => this.raw().dims);
  protected readonly prices = linkedSignal(() => this.raw().prices);
  protected readonly set = linkedSignal(() => this.raw().set);
  protected readonly target = linkedSignal(() => this.raw().target);
  protected readonly partition = linkedSignal(() => this.raw().partition);
  protected readonly grid = linkedSignal(() => this.raw().grid);
  protected readonly textIn = linkedSignal(() => this.raw().text);
  protected readonly dict = linkedSignal(() => this.raw().dict);
  protected readonly error = signal('');

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected submit(): void {
    const err = (msg: string) => {
      this.error.set(msg);
      return null;
    };
    const raw = {
      n: this.n(),
      a: this.a(),
      b: this.b(),
      weights: this.weights(),
      values: this.values(),
      capacity: this.capacity(),
      coins: this.coins(),
      amount: this.amount(),
      seq: this.seq(),
      dims: this.dims(),
      prices: this.prices(),
      set: this.set(),
      target: this.target(),
      partition: this.partition(),
      grid: this.grid(),
      text: this.textIn(),
      dict: this.dict(),
    };
    const result = parseDpInput(this.algorithm(), this.value(), raw, err);
    if (result) {
      this.error.set('');
      this.apply.emit(result);
    }
  }
}
