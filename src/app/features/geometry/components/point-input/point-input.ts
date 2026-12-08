import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { PointPreset } from '../../../../data/mocks/geometry';

/** Operations panel: presets, typed x,y list, random, clear and run. */
@Component({
  selector: 'point-input',
  templateUrl: './point-input.html',
  styleUrl: './point-input.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PointInput {
  readonly presets = input.required<readonly PointPreset[]>();
  readonly presetId = input<string | null>(null);
  readonly initial = input('');
  readonly error = input('');
  readonly note = input('');
  readonly count = input(0);

  readonly preset = output<string>();
  readonly apply = output<string>();
  readonly random = output<void>();
  readonly clear = output<void>();
  readonly run = output<void>();

  protected readonly text = signal('');

  constructor() {
    effect(() => this.text.set(this.initial()));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.apply.emit(this.text());
  }
}
