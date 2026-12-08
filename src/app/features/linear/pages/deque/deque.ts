import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { OpLog } from '../../components/op-log/op-log';
import { intField, listField } from '../../models/form';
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
    this.store.run(op, v);
  }

  protected load(): void {
    const { values, error } = listField(this.listText(), DEQUE_CAPACITY);
    if (error) return this.error.set(error);
    this.error.set('');
    this.store.load(values);
  }
}
