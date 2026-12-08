import { Injectable, computed, inject } from '@angular/core';
import { FenwickModel, TreeState } from '../models/tree';
import { FENWICK_CODE, FENWICK_MAX, FenwickEngine } from '../services/fenwick-engine';
import { TreeOpStore } from './op-store';

/** Fenwick tree page state. */
@Injectable()
export class FenwickStore extends TreeOpStore<FenwickModel> {
  private readonly engine: FenwickEngine;
  readonly n = computed(() => this.model().values.length - 1);

  constructor() {
    const engine = inject(FenwickEngine);
    super(engine.seed(), FENWICK_CODE.prefix);
    this.engine = engine;
    // open with a prefix query so the page has something to play
    this.apply(this.engine.prefix(this.model(), 11), false);
  }

  protected render(m: FenwickModel): TreeState {
    return this.engine.view(m);
  }

  prefix(iText: string): boolean {
    const i = this.int(iText, 'index', 1, this.n());
    if (i === null) return false;
    this.apply(this.engine.prefix(this.model(), i));
    return true;
  }

  range(lText: string, rText: string): boolean {
    const l = this.int(lText, 'left index', 1, this.n());
    if (l === null) return false;
    const r = this.int(rText, 'right index', 1, this.n());
    if (r === null) return false;
    if (l > r) return this.fail(`The range must go left to right: ${l} > ${r}. Try [${r}..${l}].`);
    this.apply(this.engine.range(this.model(), l, r));
    return true;
  }

  update(iText: string, vText: string): boolean {
    const i = this.int(iText, 'index', 1, this.n());
    if (i === null) return false;
    const v = this.int(vText, 'new value', -999, 999);
    if (v === null) return false;
    this.apply(this.engine.update(this.model(), i, v));
    return true;
  }

  build(text: string): boolean {
    const values = this.intList(text, 2, FENWICK_MAX, -999, 999);
    if (!values) return false;
    this.apply(this.engine.build(values));
    return true;
  }
}
