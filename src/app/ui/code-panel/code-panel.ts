import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Tooltip } from '../tooltip/tooltip';

/**
 * Pseudocode listing with the active line highlighted.
 * Lines wrap (no horizontal scrolling); a wrapped line keeps its own indentation
 * so continuation text stays aligned under the statement it belongs to.
 */
@Component({
  selector: 'code-panel',
  imports: [Tooltip],
  templateUrl: './code-panel.html',
  styleUrl: './code-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodePanel {
  readonly lines = input.required<readonly string[]>();
  readonly active = input<number | undefined>(undefined);
  readonly title = input('Pseudocode');
  /** Show the copy button. */
  readonly copyable = input(true);
  readonly copyCode = output<string>();

  protected readonly rows = computed(() =>
    this.lines().map((line) => {
      const indent = line.length - line.trimStart().length;
      return { indent, text: line.trimStart() };
    }),
  );

  protected onCopy(): void {
    this.copyCode.emit(this.lines().join('\n'));
  }
}
