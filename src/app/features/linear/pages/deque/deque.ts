import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { OpLog } from '../../components/op-log/op-log';
import { intField, listField, withInt } from '../../models/form';
import { DEQUE_CAPACITY, DequeOp } from '../../services/deque-engine';
import { DequeStore } from '../../state/deque-store';

@Component({
  selector: 'deque-page',
  imports: [VisualizerTemplate, ArrayCells, OpLog],
  providers: [DequeStore],
  templateUrl: './deque.html',
  styleUrl: './deque.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DequePage {
  protected readonly store = inject(DequeStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      pushFront: (v) => !this.store.full() && withInt(v, (x) => this.store.run('pushFront', x)),
      pushBack: (v) => !this.store.full() && withInt(v, (x) => this.store.run('pushBack', x)),
      popFront: () => !this.store.empty() && this.store.run('popFront'),
      popBack: () => !this.store.empty() && this.store.run('popBack'),
      peekFront: () => !this.store.empty() && this.store.run('peekFront'),
      peekBack: () => !this.store.empty() && this.store.run('peekBack'),
      load: (list) => {
        const { values, error } = listField(list ?? '', DEQUE_CAPACITY);
        return error ? false : this.store.load(values);
      },
    },
    { reads: ['peekFront', 'peekBack'], fresh: ['load'] },
  );
  protected readonly capacity = DEQUE_CAPACITY;
  protected readonly valueText = signal('64');
  protected readonly listText = signal('');
  protected readonly error = signal('');

  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Index moving' },
    { state: 'new', label: 'Added' },
    { state: 'removed', label: 'Removed' },
    { state: 'found', label: 'Peeked' },
  ];

  protected push(op: Extract<DequeOp, 'pushFront' | 'pushBack'>): void {
    const v = intField(this.valueText());
    if (v === null) return this.error.set('Enter a whole number to add (e.g. 64).');
    this.error.set('');
    this.ops.run(op, String(v));
  }

  protected load(): void {
    const { values, error } = listField(this.listText(), DEQUE_CAPACITY);
    if (error) return this.error.set(error);
    this.error.set('');
    this.ops.run('load', values.join(','));
  }
}
