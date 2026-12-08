import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { OpLog } from '../../components/op-log/op-log';
import { intField, listField } from '../../models/form';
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
        if (i !== null) this.store.access(i);
        break;
      }
      case 'search': {
        const v = this.value();
        if (v !== null) this.store.search(v);
        break;
      }
      case 'insert': {
        const i = this.index(n);
        const v = i === null ? null : this.value();
        if (i !== null && v !== null) this.store.insert(i, v);
        break;
      }
      case 'update': {
        const i = this.index(n - 1);
        const v = i === null ? null : this.value();
        if (i !== null && v !== null) this.store.update(i, v);
        break;
      }
      case 'delete': {
        const i = this.index(n - 1);
        if (i !== null) this.store.delete(i);
        break;
      }
      case 'reverse':
        this.error.set('');
        this.store.reverse();
    }
  }

  protected load(): void {
    const { values, error } = listField(this.listText(), ARRAY_CAPACITY);
    if (error || !values.length) {
      this.error.set(error || 'Type some numbers first, e.g. 5, 12, 8, 3');
      return;
    }
    this.error.set('');
    this.store.load(values);
  }
}
