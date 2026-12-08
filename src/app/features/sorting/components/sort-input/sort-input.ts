import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { parseNumberList } from '../../../../shared/random/seeded-random';
import { Select, SelectOption } from '../../../../ui/select/select';
import { InputPreset } from '../../models/sorting';

/** Input configuration: preset, size, custom values, shuffle and run. */
@Component({
  selector: 'sort-input',
  imports: [Select],
  templateUrl: './sort-input.html',
  styleUrl: './sort-input.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SortInput {
  readonly size = input.required<number>();
  readonly preset = input.required<InputPreset>();
  readonly min = input(4);
  readonly max = input(48);

  readonly sizeChange = output<number>();
  readonly presetChange = output<InputPreset>();
  readonly custom = output<number[]>();
  readonly shuffle = output<void>();
  readonly run = output<void>();

  protected readonly presets: SelectOption<InputPreset>[] = [
    { value: 'random', label: 'Random' },
    { value: 'nearly-sorted', label: 'Nearly sorted' },
    { value: 'reversed', label: 'Reversed' },
    { value: 'few-unique', label: 'Few unique' },
  ];
  protected readonly text = signal('');
  protected readonly error = signal('');

  protected onSize(event: Event): void {
    this.sizeChange.emit(Number((event.target as HTMLInputElement).value));
  }

  protected onPreset(preset: InputPreset | undefined): void {
    if (preset) this.presetChange.emit(preset);
  }

  protected apply(): void {
    const values = parseNumberList(this.text(), this.max());
    if (values.length < 2) {
      this.error.set('Enter at least two numbers, e.g. 34, 7, 23, 32, 5');
      return;
    }
    this.error.set('');
    this.custom.emit(values);
  }
}
