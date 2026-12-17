import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { OpLog } from '../../components/op-log/op-log';
import { StackView } from '../../components/stack-view/stack-view';
import { intField, listField, withInt } from '../../models/form';
import { StackStore } from '../../state/stack-store';

@Component({
  selector: 'stack-page',
  imports: [VisualizerTemplate, StackView, OpLog],
  providers: [StackStore],
  templateUrl: './stack.html',
  styleUrl: './stack.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StackPage {
  protected readonly store = inject(StackStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      push: (v) => !this.store.full() && withInt(v, (x) => this.store.push(x)),
      pop: () => !this.store.empty() && this.store.pop(),
      peek: () => !this.store.empty() && this.store.peek(),
      clear: () => !this.store.empty() && this.store.clear(),
      check: (text) => !!text && text.length <= 24 && this.store.checkBalanced(text),
      load: (list, capacity) => {
        const cap = intField(capacity ?? '');
        if (cap === null || cap < 2 || cap > 10) return false;
        const { values, error } = listField(list ?? '', cap);
        return error ? false : this.store.load(values, cap);
      },
    },
    { reads: ['peek'], fresh: ['load'] },
  );
  protected readonly valueText = signal('42');
  protected readonly exprText = signal('{[()()]}');
  protected readonly listText = signal('');
  protected readonly capText = signal('8');
  protected readonly error = signal('');
  protected readonly examples = ['{[()()]}', '([)]', '((a+b)*c', 'if (x[0]) { y(); }'];

  protected readonly legend: LegendItem[] = [
    { state: 'new', label: 'Pushed' },
    { state: 'active', label: 'Top' },
    { state: 'removed', label: 'Popped' },
    { state: 'found', label: 'Peeked / matched' },
  ];

  protected push(): void {
    const v = intField(this.valueText());
    if (v === null) return this.error.set('Enter a whole number to push (e.g. 42).');
    this.error.set('');
    this.ops.run('push', String(v));
  }

  protected check(): void {
    const text = this.exprText().trim();
    if (!text) return this.error.set('Type an expression with brackets, e.g. {[()]}');
    if (text.length > 24)
      return this.error.set('Keep the expression to 24 characters so it fits on screen.');
    this.error.set('');
    this.ops.run('check', text);
  }

  protected load(): void {
    const cap = intField(this.capText());
    if (cap === null || cap < 2 || cap > 10)
      return this.error.set('Capacity must be between 2 and 10.');
    const { values, error } = listField(this.listText(), cap);
    if (error) return this.error.set(error);
    this.error.set('');
    this.ops.run('load', values.join(','), String(cap));
  }
}
