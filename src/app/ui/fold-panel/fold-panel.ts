import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** Panel that can be folded down to its title. Give the host the panel classes (`panel p-4`). */
@Component({
  selector: 'fold-panel',
  templateUrl: './fold-panel.html',
  styleUrl: './fold-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.folded]': '!open()' },
})
export class FoldPanel {
  readonly heading = input.required<string>();
  readonly open = model(true);
}
