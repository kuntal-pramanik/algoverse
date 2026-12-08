import { Injectable, computed, inject, signal } from '@angular/core';
import { LcaMethod, TreeModel, TreeState } from '../models/tree';
import { inorderKeys } from '../services/binary-tree';
import { LCA_CODE, LCA_MAX, LcaEngine, findKey } from '../services/lca-engine';
import { TreeOpStore } from './op-store';

/** Lowest-common-ancestor page state. */
@Injectable()
export class LcaStore extends TreeOpStore<TreeModel> {
  private readonly engine: LcaEngine;
  private readonly _method = signal<LcaMethod>('recursive');
  readonly method = this._method.asReadonly();
  readonly keys = computed(() => inorderKeys(this.model().root));

  constructor() {
    const engine = inject(LcaEngine);
    super(engine.build(), LCA_CODE.recursive);
    this.engine = engine;
    this.apply(this.engine.lca(this.model(), 33, 55, 'recursive'), false);
  }

  protected render(m: TreeModel): TreeState {
    return this.engine.view(m);
  }

  setMethod(method: LcaMethod): void {
    this._method.set(method);
    this.clearError();
  }

  query(aText: string, bText: string): boolean {
    const a = this.int(aText, 'first key');
    if (a === null) return false;
    const b = this.int(bText, 'second key');
    if (b === null) return false;
    for (const k of [a, b]) {
      if (!findKey(this.model().root, k))
        return this.fail(
          `${k} is not in the tree – pick two keys you can see, e.g. ${this.keys().slice(0, 3).join(', ')}.`,
        );
    }
    this.apply(this.engine.lca(this.model(), a, b, this._method()));
    return true;
  }

  build(text: string): boolean {
    const keys = this.intList(text, 2, LCA_MAX);
    if (!keys) return false;
    this.apply({
      frames: [],
      model: this.engine.build([...new Set(keys)]),
      code: LCA_CODE[this._method()],
      ok: true,
    });
    return true;
  }
}
