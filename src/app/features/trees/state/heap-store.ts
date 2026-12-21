import { Injectable, computed, inject } from '@angular/core';
import { freshSeed, randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { HeapKind, HeapModel, TreeState } from '../models/tree';
import { HEAP_CODE, HEAP_MAX, HeapEngine } from '../services/heap-engine';
import { TreeOpStore } from './op-store';

/** Binary heap page state. */
@Injectable()
export class HeapStore extends TreeOpStore<HeapModel> {
  private readonly engine: HeapEngine;
  readonly kind = computed(() => this.model().kind);
  readonly size = computed(() => this.model().items.length);

  constructor() {
    const engine = inject(HeapEngine);
    super(engine.seed(), HEAP_CODE.insert);
    this.engine = engine;
  }

  protected render(m: HeapModel): TreeState {
    return this.engine.view(m);
  }

  insert(text: string): boolean {
    const v = this.int(text, 'value', -999, 999);
    if (v === null) return false;
    if (this.size() >= HEAP_MAX)
      return this.fail(
        `The heap is full for this screen (${HEAP_MAX} items) – extract some first.`,
      );
    this.apply(this.engine.insert(this.model(), v));
    return true;
  }

  extract(): boolean {
    if (!this.size()) return this.fail('The heap is empty – insert a value first.');
    this.apply(this.engine.extract(this.model()));
    return true;
  }

  /** Heapify the user's own array (animated). */
  build(text: string): boolean {
    const values = this.intList(text, 1, HEAP_MAX, -999, 999);
    if (!values) return false;
    this.apply(this.engine.build(values, this.kind()));
    return true;
  }

  /** Switching min ↔ max re-heapifies the current values (animated). */
  setKind(kind: HeapKind): void {
    if (kind === this.kind()) return;
    this.apply(
      this.engine.build(
        this.model().items.map((i) => i.value),
        kind,
      ),
    );
  }

  random(seed = freshSeed()): void {
    const rand = seededRandom(seed);
    const values = Array.from({ length: 10 }, () => randomInt(rand, 1, 99));
    this.apply(this.engine.build(values, this.kind()));
  }

  reset(): void {
    this._model.set(this.engine.seed(undefined, this.kind()));
    this.clearError();
    this.player.load([]);
  }
}
