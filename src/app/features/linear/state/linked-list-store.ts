import { Injectable, computed, inject } from '@angular/core';
import { ListMode, ListModel, ListState } from '../models/linear';
import { LIST_MAX, LinkedListEngine } from '../services/linked-list-engine';
import { OperationStore } from './operation-store';

@Injectable()
export class LinkedListStore extends OperationStore<ListModel, ListState> {
  private readonly engine = inject(LinkedListEngine);
  readonly mode = computed(() => this.model().mode);
  readonly size = computed(() => this.model().items.length);
  readonly full = computed(() => this.size() >= LIST_MAX);
  readonly empty = computed(() => this.size() === 0);

  constructor() {
    super(inject(LinkedListEngine).create('singly', [7, 14, 21, 28]));
    this.insertAt(2, 99);
  }

  protected render(model: ListModel): ListState {
    return this.engine.render(model);
  }

  insertHead(v: number): void {
    this.apply(`insertHead(${v})`, this.engine.insertHead(this.model(), v));
  }
  insertTail(v: number): void {
    this.apply(`insertTail(${v})`, this.engine.insertAt(this.model(), this.size(), v));
  }
  insertAt(i: number, v: number): void {
    this.apply(`insertAt(${i}, ${v})`, this.engine.insertAt(this.model(), i, v));
  }
  deleteAt(i: number): void {
    this.apply(`deleteAt(${i})`, this.engine.deleteAt(this.model(), i));
  }
  deleteValue(v: number): void {
    this.apply(`delete(${v})`, this.engine.deleteValue(this.model(), v));
  }
  search(v: number): void {
    this.apply(`search(${v})`, this.engine.search(this.model(), v));
  }
  reverse(): void {
    this.apply('reverse()', this.engine.reverse(this.model()));
  }
  setMode(mode: ListMode): void {
    if (mode === this.mode()) return;
    this.reset(
      this.engine.create(
        mode,
        this.model().items.map((i) => i.value),
      ),
    );
  }
  load(values: readonly number[]): void {
    this.reset(this.engine.create(this.mode(), values));
  }
}
