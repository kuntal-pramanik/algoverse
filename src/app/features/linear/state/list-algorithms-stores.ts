import { Injectable, computed, inject, signal } from '@angular/core';
import { ListState } from '../models/linear';
import { CycleModel, ListAlgorithmsEngine, MergeModel } from '../services/list-algorithms-engine';
import { OperationStore } from './operation-store';

/** Floyd cycle detection page state. */
@Injectable()
export class CycleStore extends OperationStore<CycleModel, ListState> {
  private readonly engine = inject(ListAlgorithmsEngine);
  private readonly _result = signal<string>('');
  readonly result = this._result.asReadonly();
  readonly size = computed(() => this.model().values.length);

  constructor() {
    super({ values: [3, 8, 1, 9, 4, 7, 2, 6], loopAt: 3 });
    this.run(false);
  }

  protected render(m: CycleModel): ListState {
    return this.engine.drawCycle(m);
  }

  load(values: readonly number[], loopAt: number): void {
    this.reset({ values: [...values], loopAt });
    this.run();
  }

  run(autoplay = true): void {
    const r = this.engine.detectCycle(this.model());
    this._result.set(
      r.start === null
        ? 'No cycle'
        : `Cycle starts at index ${r.start} (value ${this.model().values[r.start]})`,
    );
    this.apply(
      this.model().loopAt >= 0 ? `detect (loop → ${this.model().loopAt})` : 'detect (no loop)',
      r,
      autoplay,
    );
  }
}

/** Merge two sorted lists page state. */
@Injectable()
export class MergeListsStore extends OperationStore<MergeModel, ListState> {
  private readonly engine = inject(ListAlgorithmsEngine);
  private readonly _merged = signal<readonly number[]>([]);
  readonly merged = this._merged.asReadonly();

  constructor() {
    super({ a: [1, 4, 7, 9], b: [2, 3, 8, 10, 12] });
    this.run(false);
  }

  protected render(m: MergeModel): ListState {
    return this.engine.drawMergeStart(m);
  }

  load(a: readonly number[], b: readonly number[]): void {
    const sort = (x: readonly number[]) => [...x].sort((p, q) => p - q);
    this.reset({ a: sort(a), b: sort(b) });
    this.run();
  }

  run(autoplay = true): void {
    const r = this.engine.merge(this.model());
    this._merged.set(r.merged);
    this.apply(`merge(${this.model().a.length} + ${this.model().b.length} nodes)`, r, autoplay);
  }
}
