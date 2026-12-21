import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { OpLog } from '../../components/op-log/op-log';
import { indexField, intField, listField, withInt } from '../../models/form';
import { ListMode } from '../../models/linear';
import { LIST_MAX } from '../../services/linked-list-engine';
import { LinkedListStore } from '../../state/linked-list-store';

type ListOp = 'head' | 'tail' | 'at' | 'deleteAt' | 'deleteValue' | 'search';

@Component({
  selector: 'linked-list-page',
  imports: [VisualizerTemplate, GraphCanvas, SegmentedControl, OpLog],
  providers: [LinkedListStore],
  templateUrl: './linked-list.html',
  styleUrl: './linked-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LinkedListPage {
  protected readonly store = inject(LinkedListStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      mode: (m) => {
        const mode = this.modes.find((x) => x.id === m)?.id;
        return mode ? this.store.setMode(mode) : false;
      },
      head: (v) => !this.store.full() && withInt(v, (x) => this.store.insertHead(x)),
      tail: (v) => !this.store.full() && withInt(v, (x) => this.store.insertTail(x)),
      insertAt: (at, v) => {
        const i = indexField(at, this.store.size());
        return i !== null && !this.store.full() && withInt(v, (x) => this.store.insertAt(i, x));
      },
      deleteAt: (at) => {
        const i = indexField(at, this.store.size() - 1);
        return i === null ? false : this.store.deleteAt(i);
      },
      deleteValue: (v) => withInt(v, (x) => this.store.deleteValue(x)),
      search: (v) => withInt(v, (x) => this.store.search(x)),
      reverse: () => this.store.size() > 1 && this.store.reverse(),
      load: (list) => {
        const { values, error } = listField(list ?? '', LIST_MAX);
        return error ? false : this.store.load(values);
      },
    },
    { reads: ['search'], fresh: ['load'], settings: ['mode'] },
  );
  protected readonly max = LIST_MAX;
  protected readonly valueText = signal('35');
  protected readonly indexText = signal('1');
  protected readonly listText = signal('');
  protected readonly error = signal('');

  protected readonly modes: SegmentOption<ListMode>[] = [
    { id: 'singly', label: 'Singly' },
    { id: 'doubly', label: 'Doubly' },
    { id: 'circular', label: 'Circular' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'curr / prev' },
    { state: 'compare', label: 'Comparing' },
    { state: 'new', label: 'New node' },
    { state: 'removed', label: 'Unlinked' },
    { state: 'swap', label: 'Pointer flipped' },
    { state: 'found', label: 'Found' },
  ];

  private value(): number | null {
    const v = intField(this.valueText());
    this.error.set(v === null ? 'Enter a whole number as the value (e.g. 35).' : '');
    return v;
  }

  private index(max: number): number | null {
    const i = intField(this.indexText());
    if (i === null || i < 0 || i > max) {
      this.error.set(`Index must be a whole number from 0 to ${max}.`);
      return null;
    }
    this.error.set('');
    return i;
  }

  protected run(op: ListOp): void {
    const n = this.store.size();
    if (op === 'deleteAt') {
      const i = this.index(n - 1);
      if (i !== null) this.ops.run('deleteAt', String(i));
      return;
    }
    if (op === 'at') {
      const i = this.index(n);
      const v = i === null ? null : this.value();
      if (i !== null && v !== null) this.ops.run('insertAt', String(i), String(v));
      return;
    }
    const v = this.value();
    if (v === null) return;
    this.ops.run(op, String(v));
  }

  protected load(): void {
    const { values, error } = listField(this.listText(), LIST_MAX);
    if (error) return this.error.set(error);
    this.error.set('');
    this.ops.run('load', values.join(','));
  }
}
