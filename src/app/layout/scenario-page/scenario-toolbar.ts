import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { SegmentOption, SegmentedControl } from '../../ui/segmented-control/segmented-control';
import { Select, SelectOption } from '../../ui/select/select';
import { FieldValues, ScenarioField } from './scenario';

/** Switchers of a scenario above the canvas: `choice` fields as a row, `select` fields as lists. */
@Component({
  selector: 'scenario-toolbar',
  imports: [SegmentedControl, Select],
  templateUrl: './scenario-toolbar.html',
  styleUrl: './scenario-toolbar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScenarioToolbar {
  readonly fields = input.required<readonly ScenarioField[]>();
  readonly values = input.required<FieldValues>();
  readonly pick = output<{ readonly id: string; readonly value: string }>();

  protected readonly choices = computed(() =>
    this.fields()
      .filter((f) => f.kind === 'choice')
      .map((f) => ({ ...f, segments: [...(f.options ?? [])] as SegmentOption[] })),
  );
  protected readonly selects = computed(() =>
    this.fields()
      .filter((f) => f.kind === 'select')
      .map((f) => ({
        ...f,
        items: (f.options ?? []).map<SelectOption>((o) => ({ value: o.id, label: o.label })),
      })),
  );

  protected choose(id: string, value: string | undefined): void {
    if (value !== undefined && value !== this.values()[id]) this.pick.emit({ id, value });
  }
}
