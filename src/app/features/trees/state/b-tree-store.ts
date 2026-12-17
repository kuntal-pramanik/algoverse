import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { BTreeModel, BTreeState } from '../models/tree';
import {
  BTREE_CODE,
  BTREE_MAX_KEYS,
  BTREE_SEED,
  BTreeEngine,
  BTreeResult,
  btreeKeys,
} from '../services/b-tree-engine';

export const ORDERS: readonly number[] = [3, 4, 5];

/** B-tree page state (multi-key nodes need their own canvas state, so no TreeOpStore). */
@Injectable()
export class BTreeStore {
  private readonly engine = inject(BTreeEngine);
  readonly player = new StepPlayer<BTreeState>();

  private readonly _model = signal<BTreeModel>(this.engine.seed(3, BTREE_SEED.slice(0, -1)));
  private readonly _code = signal<readonly string[]>(BTREE_CODE.insert);
  private readonly _error = signal('');

  readonly model = this._model.asReadonly();
  readonly code = this._code.asReadonly();
  readonly error = this._error.asReadonly();
  readonly order = computed(() => this._model().order);
  readonly count = computed(() => btreeKeys(this._model().root).length);
  readonly full = computed(() => this.count() >= BTREE_MAX_KEYS);
  readonly view = computed<BTreeState>(
    () => this.player.current()?.state ?? this.engine.view(this._model()),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    // the last seed key causes a split – a good first animation
    this.run(this.engine.insert(this._model(), BTREE_SEED[BTREE_SEED.length - 1]), false);
  }

  setOrder(order: number): void {
    if (!ORDERS.includes(order) || order === this.order()) return;
    this._model.set(this.engine.seed(order, btreeKeys(this._model().root)));
    this._error.set('');
    this.player.load([]);
  }

  insert(text: string): boolean {
    const key = this.parse(text);
    if (key === null) return false;
    if (this.full())
      return this.fail(
        `The canvas holds up to ${BTREE_MAX_KEYS} keys – empty the tree or build a smaller one.`,
      );
    const r = this.engine.insert(this._model(), key);
    this.run(r);
    if (!r.ok) this._error.set(`${key} is already in the tree.`);
    return r.ok;
  }

  remove(text: string): boolean {
    const key = this.parse(text);
    if (key === null) return false;
    if (!this.count()) return this.fail('The tree is empty – insert something first.');
    this.run(this.engine.delete(this._model(), key));
    return true;
  }

  search(text: string): boolean {
    const key = this.parse(text);
    if (key === null) return false;
    this.run(this.engine.search(this._model(), key));
    return true;
  }

  build(text: string): boolean {
    const parts = text.split(/[\s,;]+/).filter(Boolean);
    if (!parts.length) return this.fail('Enter some keys, e.g. 10, 20, 5, 6, 12.');
    if (parts.length > BTREE_MAX_KEYS)
      return this.fail(
        `At most ${BTREE_MAX_KEYS} keys fit on screen – you entered ${parts.length}.`,
      );
    const bad = parts.find((p) => !/^-?\d+$/.test(p) || Math.abs(Number(p)) > 999);
    if (bad) return this.fail(`"${bad}" is not a whole number between −999 and 999.`);
    const keys = [...new Set(parts.map(Number))];
    // build silently up to the last key, then animate the last insertion
    const base = this.engine.seed(this.order(), keys.slice(0, -1));
    this._model.set(base);
    this.run(this.engine.insert(base, keys[keys.length - 1]));
    return true;
  }

  reset(): void {
    this._model.set(this.engine.empty(this.order()));
    this._error.set('');
    this.player.load([]);
  }

  private run(r: BTreeResult, autoplay = true): void {
    this._model.set(r.model);
    this._code.set(r.code);
    this._error.set('');
    this.player.load(r.frames, autoplay);
  }

  private parse(text: string): number | null {
    const t = text.trim();
    if (!/^-?\d+$/.test(t) || Math.abs(Number(t)) > 999) {
      this.fail('Type a whole number between −999 and 999.');
      return null;
    }
    return Number(t);
  }

  private fail(message: string): false {
    this._error.set(message);
    return false;
  }
}
