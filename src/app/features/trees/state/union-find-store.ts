import { Injectable, computed, inject } from '@angular/core';
import { TreeState, UnionFindModel } from '../models/tree';
import { UF_CODE, UF_SIZE, UnionFindEngine } from '../services/union-find-engine';
import { TreeOpStore } from './op-store';

export const UF_MIN = 2;
export const UF_MAX = 16;

/** Union-Find page state. */
@Injectable()
export class UnionFindStore extends TreeOpStore<UnionFindModel> {
  private readonly engine: UnionFindEngine;
  readonly n = computed(() => this.model().parent.length);
  readonly sets = computed(() => this.model().parent.filter((p, i) => p === i).length);

  constructor() {
    const engine = inject(UnionFindEngine);
    super(engine.seed(), UF_CODE.union);
    this.engine = engine;
  }

  protected render(m: UnionFindModel): TreeState {
    return this.engine.view(m);
  }

  union(aText: string, bText: string): boolean {
    const a = this.int(aText, 'first element', 0, this.n() - 1);
    if (a === null) return false;
    const b = this.int(bText, 'second element', 0, this.n() - 1);
    if (b === null) return false;
    this.apply(this.engine.union(this.model(), a, b));
    return true;
  }

  find(text: string): boolean {
    const x = this.int(text, 'element', 0, this.n() - 1);
    if (x === null) return false;
    this.apply(this.engine.find(this.model(), x));
    return true;
  }

  /** Starts over with `n` singleton sets chosen by the user. */
  resize(text: string): boolean {
    const n = this.int(text, 'number of elements', UF_MIN, UF_MAX);
    if (n === null) return false;
    this.load(this.engine.seed(n, []));
    return true;
  }

  reset(): void {
    this.load(this.engine.seed(UF_SIZE));
  }

  private load(m: UnionFindModel): void {
    this._model.set(m);
    this.clearError();
    this.player.load([]);
  }
}
