import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { InputPreset } from '../../models/greedy';

export interface InputSubmit {
  readonly text: string;
  readonly number: number;
}

/** Text (+ optional number) input with presets, validation message and a Run button. */
let nextFieldId = 0;

@Component({
  selector: 'input-panel',
  templateUrl: './input-panel.html',
  styleUrl: './input-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InputPanel {
  /** Unique id linking the visible label to whichever control (input / textarea) is shown. */
  protected readonly fieldId = `greedy-input-${nextFieldId++}`;
  readonly label = input.required<string>();
  readonly text = input.required<string>();
  readonly hint = input('');
  readonly placeholder = input('');
  readonly presets = input<readonly InputPreset[]>([]);
  readonly error = input('');
  /** When set, a numeric field is shown next to the text. */
  readonly numberLabel = input<string | undefined>(undefined);
  readonly number = input(0);
  readonly numberMax = input(999);
  readonly multiline = input(false);
  readonly runLabel = input('Run');

  readonly run = output<InputSubmit>();

  protected readonly draft = linkedSignal(() => this.text());
  protected readonly draftNumber = linkedSignal(() => this.number());

  protected send(): void {
    this.run.emit({ text: this.draft(), number: this.draftNumber() });
  }

  protected pick(p: InputPreset): void {
    this.draft.set(p.text);
    if (p.number !== undefined) this.draftNumber.set(p.number);
    this.run.emit({ text: p.text, number: p.number ?? this.draftNumber() });
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey || !this.multiline())) {
      event.preventDefault();
      this.send();
    }
  }
}
