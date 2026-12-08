import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VarValue } from '../../shared/player/frame';

/** Live variables / calculations of the current frame. */
@Component({
  selector: 'vars-panel',
  templateUrl: './vars-panel.html',
  styleUrl: './vars-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VarsPanel {
  readonly vars = input<Readonly<Record<string, VarValue>> | undefined>(undefined);
  readonly title = input('Variables & calculations');

  protected readonly entries = computed(() =>
    Object.entries(this.vars() ?? {}).map(([key, value]) => ({
      key,
      value:
        value === null
          ? '∅'
          : typeof value === 'boolean'
            ? value
              ? 'true'
              : 'false'
            : String(value),
      wide: String(value ?? '').length > 14,
    })),
  );
}
