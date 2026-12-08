import { Injectable, computed, inject } from '@angular/core';
import { ARRAY_CAPACITY, ArrayEngine } from '../services/array-engine';
import { ArrayModel, CellsState } from '../models/linear';
import { OperationStore } from './operation-store';

export const ARRAY_DEFAULT = [17, 4, 29, 8, 42, 15, 23];

@Injectable()
export class ArrayStore extends OperationStore<ArrayModel, CellsState> {
  private readonly engine = inject(ArrayEngine);
  readonly size = computed(() => this.model().items.length);
  readonly full = computed(() => this.size() >= this.model().capacity);
  readonly empty = computed(() => this.size() === 0);

  constructor() {
    super(inject(ArrayEngine).create(ARRAY_DEFAULT));
    this.insert(2, 99);
  }

  protected render(model: ArrayModel): CellsState {
    return { cells: model.items.map((i) => ({ id: i.id, value: i.value })), pointers: [] };
  }

  access(i: number): void {
    this.apply(`access(${i})`, this.engine.access(this.model(), i));
  }
  search(v: number): void {
    this.apply(`search(${v})`, this.engine.search(this.model(), v));
  }
  insert(i: number, v: number): void {
    this.apply(`insert(${i}, ${v})`, this.engine.insert(this.model(), i, v));
  }
  delete(i: number): void {
    this.apply(`delete(${i})`, this.engine.delete(this.model(), i));
  }
  update(i: number, v: number): void {
    this.apply(`update(${i}, ${v})`, this.engine.update(this.model(), i, v));
  }
  reverse(): void {
    this.apply('reverse()', this.engine.reverse(this.model()));
  }
  load(values: readonly number[]): void {
    this.reset(this.engine.create(values, ARRAY_CAPACITY));
  }
}
