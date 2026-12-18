import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

/** Small editor for the body of one JavaScript function. Tab indents, Ctrl/Cmd + Enter runs. */
@Component({
  selector: 'code-editor',
  templateUrl: './code-editor.html',
  styleUrl: './code-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeEditor {
  readonly code = model.required<string>();
  /** First line shown above the editor, e.g. `function search(n, target, peek) {`. */
  readonly signature = input.required<string>();
  readonly label = input('Your code');
  readonly maxLength = input(4000);
  readonly run = output<void>();

  protected onKey(event: KeyboardEvent): void {
    const area = event.target as HTMLTextAreaElement;
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.run.emit();
    } else if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      const { selectionStart: a, selectionEnd: b, value } = area;
      area.value = value.slice(0, a) + '  ' + value.slice(b);
      area.selectionStart = area.selectionEnd = a + 2;
      this.code.set(area.value);
    }
  }
}
