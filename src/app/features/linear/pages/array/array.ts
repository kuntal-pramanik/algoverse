import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { OpLog } from '../../components/op-log/op-log';
import { indexField, intField, listField, withInt } from '../../models/form';
import { ARRAY_CAPACITY } from '../../services/array-engine';
import { ArrayStore } from '../../state/array-store';

@Component({
  selector: 'array-page',
  imports: [VisualizerTemplate, ArrayCells, OpLog],
  providers: [ArrayStore],
  templateUrl: './array.html',
  styleUrl: './array.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArrayPage {
  protected readonly store = inject(ArrayStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      access: (i) => this.at(i, 1, (k) => this.store.access(k)),
      search: (v) => withInt(v, (x) => this.store.search(x)),
      insert: (i, v) =>
        !this.store.full() && this.at(i, 0, (k) => withInt(v, (x) => this.store.insert(k, x))),
      update: (i, v) => this.at(i, 1, (k) => withInt(v, (x) => this.store.update(k, x))),
      delete: (i) => this.at(i, 1, (k) => this.store.delete(k)),
      reverse: () => this.store.reverse(),
      load: (list) => {
        const { values, error } = listField(list ?? '', ARRAY_CAPACITY);
        return error || !values.length ? false : this.store.load(values);
      },
    },
    { reads: ['access', 'search'], fresh: ['load'] },
  );
  protected readonly capacity = ARRAY_CAPACITY;
  protected readonly valueText = signal('50');
  protected readonly indexText = signal('1');
  protected readonly listText = signal('');
  protected readonly error = signal('');

  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Addressed' },
    { state: 'compare', label: 'Comparing' },
    { state: 'swap', label: 'Shifted / swapped' },
    { state: 'new', label: 'New value' },
    { state: 'removed', label: 'Removed' },
    { state: 'found', label: 'Result' },
  ];

  /** Calls `use` with a valid index; `gap` 1 = existing items only, 0 = also the free end. */
  private at(text: string | undefined, gap: 0 | 1, use: (i: number) => unknown): unknown {
    const i = indexField(text, this.store.size() - gap);
    return i === null ? false : use(i);
  }

  private value(): number | null {
    const v = intField(this.valueText());
    this.error.set(v === null ? 'Enter a whole number as the value (e.g. 42).' : '');
    return v;
  }

  private index(max: number): number | null {
    const i = intField(this.indexText());
    if (i === null || i < 0 || i > max) {
      this.error.set(
        max < 0 ? 'The array is empty.' : `Index must be a whole number from 0 to ${max}.`,
      );
      return null;
    }
    this.error.set('');
    return i;
  }

  protected run(op: 'access' | 'search' | 'insert' | 'update' | 'delete' | 'reverse'): void {
    const n = this.store.size();
    switch (op) {
      case 'access': {
        const i = this.index(n - 1);
        if (i !== null) this.ops.run('access', String(i));
        break;
      }
      case 'search': {
        const v = this.value();
        if (v !== null) this.ops.run('search', String(v));
        break;
      }
      case 'insert': {
        const i = this.index(n);
        const v = i === null ? null : this.value();
        if (i !== null && v !== null) this.ops.run('insert', String(i), String(v));
        break;
      }
      case 'update': {
        const i = this.index(n - 1);
        const v = i === null ? null : this.value();
        if (i !== null && v !== null) this.ops.run('update', String(i), String(v));
        break;
      }
      case 'delete': {
        const i = this.index(n - 1);
        if (i !== null) this.ops.run('delete', String(i));
        break;
      }
      case 'reverse':
        this.error.set('');
        this.ops.run('reverse');
    }
  }

  protected load(): void {
    const { values, error } = listField(this.listText(), ARRAY_CAPACITY);
    if (error || !values.length) {
      this.error.set(error || 'Type some numbers first, e.g. 5, 12, 8, 3');
      return;
    }
    this.error.set('');
    this.ops.run('load', values.join(','));
  }
}
