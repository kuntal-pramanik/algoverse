import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { OpLog } from '../../components/op-log/op-log';
import { intField, listField } from '../../models/form';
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
      if (i !== null) this.store.deleteAt(i);
      return;
    }
    if (op === 'at') {
      const i = this.index(n);
      const v = i === null ? null : this.value();
      if (i !== null && v !== null) this.store.insertAt(i, v);
      return;
    }
    const v = this.value();
    if (v === null) return;
    if (op === 'head') this.store.insertHead(v);
    else if (op === 'tail') this.store.insertTail(v);
    else if (op === 'deleteValue') this.store.deleteValue(v);
    else this.store.search(v);
  }

  protected load(): void {
    const { values, error } = listField(this.listText(), LIST_MAX);
    if (error) return this.error.set(error);
    this.error.set('');
    this.store.load(values);
  }
}
