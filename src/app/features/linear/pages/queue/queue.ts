import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells, CellPointer } from '../../../../ui/array-cells/array-cells';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { OpLog } from '../../components/op-log/op-log';
import { RingBuffer } from '../../components/ring-buffer/ring-buffer';
import { intField, listField, withInt } from '../../models/form';
import { QueueMode } from '../../models/linear';
import { QueueStore } from '../../state/queue-store';

@Component({
  selector: 'queue-page',
  imports: [VisualizerTemplate, ArrayCells, RingBuffer, SegmentedControl, OpLog],
  providers: [QueueStore],
  templateUrl: './queue.html',
  styleUrl: './queue.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QueuePage {
  protected readonly store = inject(QueueStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      mode: (m) => {
        const mode = this.modes.find((x) => x.id === m)?.id;
        return mode ? this.store.setMode(mode) : false;
      },
      enqueue: (v) => withInt(v, (x) => this.store.enqueue(x)),
      dequeue: () => !this.store.empty() && this.store.dequeue(),
      peek: () => !this.store.empty() && this.store.peek(),
      load: (list, capacity) => {
        const cap = intField(capacity ?? '');
        if (cap === null || cap < 3 || cap > 12) return false;
        const { values, error } = listField(list ?? '', cap);
        return error ? false : this.store.load(values, cap);
      },
    },
    { reads: ['peek'], fresh: ['load'], settings: ['mode'] },
  );
  protected readonly valueText = signal('33');
  protected readonly listText = signal('');
  protected readonly capText = signal('8');
  protected readonly error = signal('');

  protected readonly modes: SegmentOption<QueueMode>[] = [
    { id: 'circular', label: 'Circular queue (ring buffer)' },
    { id: 'linear', label: 'Linear queue' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Pointer target' },
    { state: 'new', label: 'Enqueued' },
    { state: 'removed', label: 'Dequeued' },
    { state: 'found', label: 'Peeked' },
  ];

  protected readonly pointers = computed<CellPointer[]>(() => {
    const v = this.store.view();
    const out: CellPointer[] = [{ index: v.front, label: 'front', tone: 'active' }];
    if (v.rear >= 0) out.push({ index: v.rear, label: 'rear', tone: 'pivot', above: true });
    return out;
  });

  protected enqueue(): void {
    const v = intField(this.valueText());
    if (v === null) return this.error.set('Enter a whole number to enqueue (e.g. 33).');
    this.error.set('');
    this.ops.run('enqueue', String(v));
  }

  protected load(): void {
    const cap = intField(this.capText());
    if (cap === null || cap < 3 || cap > 12)
      return this.error.set('Capacity must be between 3 and 12.');
    const { values, error } = listField(this.listText(), cap);
    if (error) return this.error.set(error);
    this.error.set('');
    this.ops.run('load', values.join(','), String(cap));
  }
}
