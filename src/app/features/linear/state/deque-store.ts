import { Injectable, computed, inject } from '@angular/core';
import { CellsState, DequeModel } from '../models/linear';
import { DequeEngine, DequeOp } from '../services/deque-engine';
import { OperationStore } from './operation-store';

const LABEL: Record<DequeOp, string> = {
  pushFront: 'pushFront',
  pushBack: 'pushBack',
  popFront: 'popFront',
  popBack: 'popBack',
  peekFront: 'peekFront',
  peekBack: 'peekBack',
};

@Injectable()
export class DequeStore extends OperationStore<DequeModel, CellsState> {
  private readonly engine = inject(DequeEngine);
  readonly size = computed(() => this.model().items.length);
  readonly full = computed(() => this.size() >= this.model().capacity);
  readonly empty = computed(() => this.size() === 0);

  constructor() {
    super(inject(DequeEngine).create([20, 35, 11]));
    this.run('pushFront', 8);
  }

  protected render(model: DequeModel): CellsState {
    return this.engine.render(model.items);
  }

  run(op: DequeOp, value = 0): void {
    const label = op.startsWith('push') ? `${LABEL[op]}(${value})` : `${LABEL[op]}()`;
    this.apply(label, this.engine.run(this.model(), op, value));
  }
  load(values: readonly number[]): void {
    this.reset(this.engine.create(values));
  }
}
