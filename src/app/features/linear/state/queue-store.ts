import { Injectable, computed, inject } from '@angular/core';
import { QueueMode, QueueModel, QueueState } from '../models/linear';
import { QUEUE_CAPACITY, QueueEngine } from '../services/queue-engine';
import { OperationStore } from './operation-store';

@Injectable()
export class QueueStore extends OperationStore<QueueModel, QueueState> {
  private readonly engine = inject(QueueEngine);
  readonly mode = computed(() => this.model().mode);
  readonly capacity = computed(() => this.model().slots.length);
  readonly full = computed(() => this.engine.isFull(this.model()));
  readonly empty = computed(() => this.engine.isEmpty(this.model()));

  constructor() {
    super(inject(QueueEngine).create('circular', [5, 18, 9, 27]));
    this.enqueue(14);
  }

  protected render(model: QueueModel): QueueState {
    return this.engine.render(model);
  }

  enqueue(v: number): void {
    this.apply(`enqueue(${v})`, this.engine.enqueue(this.model(), v));
  }
  dequeue(): void {
    this.apply('dequeue()', this.engine.dequeue(this.model()));
  }
  peek(): void {
    this.apply('peek()', this.engine.peek(this.model()));
  }
  setMode(mode: QueueMode): void {
    if (mode === this.mode()) return;
    const m = this.model();
    const values: number[] = [];
    for (let k = 0; k < m.count; k++)
      values.push(Number(m.slots[(m.front + k) % m.slots.length]!.value));
    this.reset(this.engine.create(mode, values, m.slots.length));
  }
  load(values: readonly number[], capacity = QUEUE_CAPACITY): void {
    this.reset(this.engine.create(this.mode(), values, capacity));
  }
}
