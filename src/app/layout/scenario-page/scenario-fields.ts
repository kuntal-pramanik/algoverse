import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FieldValues, ScenarioField } from './scenario';

/** Text and number inputs of a scenario; place it inside a wrapping flex `<form>`. */
@Component({
  selector: 'scenario-fields',
  templateUrl: './scenario-fields.html',
  styleUrl: './scenario-fields.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScenarioFields {
  readonly fields = input.required<readonly ScenarioField[]>();
  readonly values = input.required<FieldValues>();
  readonly edit = output<{ readonly id: string; readonly value: string }>();

  protected readonly inputs = computed(() =>
    this.fields().filter((f) => f.kind === 'text' || f.kind === 'number'),
  );
}
