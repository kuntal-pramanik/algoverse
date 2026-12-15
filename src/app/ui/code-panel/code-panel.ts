import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { Tooltip } from '../tooltip/tooltip';

/** A real-code listing shown as an extra tab next to the pseudocode. */
export interface CodeTab {
  readonly id: string;
  /** Tab caption, e.g. "Python". */
  readonly label: string;
  /** Lines with the 0-based pseudocode line they implement (highlighted with it). */
  readonly lines: readonly { readonly text: string; readonly step?: number }[];
}

/** Id of the built-in pseudocode tab. */
export const PSEUDO_TAB = 'pseudo';

/**
 * Pseudocode listing with the active line highlighted, plus optional real-code tabs
 * (Python, JavaScript…) whose lines light up together with the pseudocode line they implement.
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
  /** Real-code tabs; none → only the pseudocode is shown. */
  readonly tabs = input<readonly CodeTab[]>([]);
  /** Selected tab id (`PSEUDO_TAB` or a `CodeTab.id`). */
  readonly tab = model<string>(PSEUDO_TAB);
  /** Show the copy button. */
  readonly copyable = input(true);
  readonly copyCode = output<string>();
  /** Pseudocode lines that run in the current animation; these can be clicked. */
  readonly runnable = input<ReadonlySet<number>>(new Set());
  /** The learner asks to jump to the next step that runs this pseudocode line. */
  readonly lineJump = output<number>();

  protected readonly pseudo = PSEUDO_TAB;

  /** The selected real-code tab, if it exists for this algorithm. */
  protected readonly current = computed(() => this.tabs().find((t) => t.id === this.tab()));

  protected readonly rows = computed(() => {
    const active = this.active();
    const tab = this.current();
    const lines = tab
      ? tab.lines.map((l) => ({ text: l.text, step: l.step }))
      : this.lines().map((text, step) => ({ text, step }));
    const runnable = this.runnable();
    return lines.map(({ text, step }: { text: string; step?: number }) => {
      const indent = text.length - text.trimStart().length;
      return {
        indent,
        text: text.trimStart(),
        on: step !== undefined && step === active,
        jump: step !== undefined && runnable.has(step) ? step : null,
      };
    });
  });

  protected onCopy(): void {
    const tab = this.current();
    this.copyCode.emit((tab ? tab.lines.map((l) => l.text) : this.lines()).join('\n'));
  }
}
