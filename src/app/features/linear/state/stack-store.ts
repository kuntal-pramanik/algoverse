import { Injectable, computed, inject } from '@angular/core';
import { StackModel, StackState } from '../models/linear';
import { StackEngine } from '../services/stack-engine';
import { OperationStore } from './operation-store';

@Injectable()
export class StackStore extends OperationStore<StackModel, StackState> {
  private readonly engine = inject(StackEngine);
  readonly size = computed(() => this.model().items.length);
  readonly full = computed(() => this.size() >= this.model().capacity);
  readonly empty = computed(() => this.size() === 0);

  constructor() {
    super(inject(StackEngine).create([12, 7, 31]));
    this.push(25);
  }

  protected render(model: StackModel): StackState {
    return { items: model.items, capacity: model.capacity };
  }

  push(v: number | string): void {
    this.apply(`push(${v})`, this.engine.push(this.model(), v));
  }
  pop(): void {
    this.apply('pop()', this.engine.pop(this.model()));
  }
  peek(): void {
    this.apply('peek()', this.engine.peek(this.model()));
  }
  clear(): void {
    this.apply('clear()', this.engine.clear(this.model()));
  }
  checkBalanced(text: string): void {
    this.apply(`balanced("${text}")`, this.engine.balanced(this.model(), text));
  }
  load(values: readonly number[], capacity: number): void {
    this.reset(this.engine.create(values, capacity));
  }
}
