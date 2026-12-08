import { Injectable, computed, inject } from '@angular/core';
import { SegmentModel, TreeState } from '../models/tree';
import { SEG_CODE, SEG_MAX, SegmentTreeEngine } from '../services/segment-tree-engine';
import { TreeOpStore } from './op-store';

/** Segment tree page state. */
@Injectable()
export class SegmentTreeStore extends TreeOpStore<SegmentModel> {
  private readonly engine: SegmentTreeEngine;
  readonly n = computed(() => this.model().values.length);

  constructor() {
    const engine = inject(SegmentTreeEngine);
    super(engine.seed(), SEG_CODE.query);
    this.engine = engine;
  }

  protected render(m: SegmentModel): TreeState {
    return this.engine.view(m);
  }

  query(lText: string, rText: string): boolean {
    const last = this.n() - 1;
    const l = this.int(lText, 'left index', 0, last);
    if (l === null) return false;
    const r = this.int(rText, 'right index', 0, last);
    if (r === null) return false;
    if (l > r) return this.fail(`The range must go left to right: ${l} > ${r}. Try [${r}..${l}].`);
    this.apply(this.engine.query(this.model(), l, r));
    return true;
  }

  update(iText: string, vText: string): boolean {
    const i = this.int(iText, 'index', 0, this.n() - 1);
    if (i === null) return false;
    const v = this.int(vText, 'new value', -999, 999);
    if (v === null) return false;
    this.apply(this.engine.update(this.model(), i, v));
    return true;
  }

  /** Builds (animated) over the user's own array. */
  build(text: string): boolean {
    const values = this.intList(text, 2, SEG_MAX, -999, 999);
    if (!values) return false;
    this.apply(this.engine.build(values));
    return true;
  }

  rebuild(): void {
    this.apply(this.engine.build(this.model().values));
  }

  reset(): void {
    this._model.set(this.engine.seed());
    this.clearError();
    this.player.load([]);
  }
}
