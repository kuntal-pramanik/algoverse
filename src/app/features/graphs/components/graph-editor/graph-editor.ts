import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';

/** Text editor for a user-defined edge list ("A-B 4, B-C 2" or "A>B 3"). */
@Component({
  selector: 'graph-editor',
  templateUrl: './graph-editor.html',
  styleUrl: './graph-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphEditor {
  /** Edge list of the graph currently shown – prefilled into the editor. */
  readonly initial = input('');
  readonly error = input('');
  readonly apply = output<string>();

  protected readonly text = linkedSignal(() => this.initial());

  protected readonly examples = [
    { label: 'Triangle', text: 'A-B 4, B-C 2, A-C 7' },
    { label: 'One-way', text: 'A>B 3, A>C 1, C>B 1, B>D 2, C>D 6' },
    { label: 'Negative', text: 'S>A 4, S>B 5, A>C -3, B>C 2, C>T 1' },
    { label: 'Course DAG', text: 'M>P, M>D, P>A, D>A, A>X' },
  ];

  protected submit(): void {
    this.apply.emit(this.text());
  }

  protected useExample(text: string): void {
    this.text.set(text);
    this.apply.emit(text);
  }
}
