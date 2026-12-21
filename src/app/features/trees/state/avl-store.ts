import { Injectable, inject } from '@angular/core';
import { freshSeed, randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { TreeModel, TreeState } from '../models/tree';
import { size } from '../services/binary-tree';
import { AVL_CODE, AvlEngine } from '../services/avl-engine';
import { TreeOpStore } from './op-store';

export const AVL_MAX_NODES = 31;

/** AVL tree page state. */
@Injectable()
export class AvlStore extends TreeOpStore<TreeModel> {
  private readonly engine: AvlEngine;

  constructor() {
    const engine = inject(AvlEngine);
    super(engine.seed(), AVL_CODE.insert);
    this.engine = engine;
  }

  protected render(m: TreeModel): TreeState {
    return this.engine.view(m);
  }

  insert(text: string): boolean {
    const key = this.int(text, 'key', 0, 999);
    if (key === null) return false;
    if (size(this.model().root) >= AVL_MAX_NODES)
      return this.fail(`The tree is full for this screen (${AVL_MAX_NODES} nodes).`);
    this.apply(this.engine.insert(this.model(), key));
    return true;
  }

  remove(text: string): boolean {
    const key = this.int(text, 'key', 0, 999);
    if (key === null) return false;
    if (!this.model().root) return this.fail('The tree is empty – insert something first.');
    this.apply(this.engine.delete(this.model(), key));
    return true;
  }

  build(text: string): boolean {
    const keys = this.intList(text, 1, AVL_MAX_NODES, 0, 999);
    if (!keys) return false;
    this.load(this.engine.seed(keys));
    return true;
  }

  random(seed = freshSeed()): void {
    const rand = seededRandom(seed);
    const keys = new Set<number>();
    while (keys.size < 9) keys.add(randomInt(rand, 1, 99));
    this.load(this.engine.seed([...keys]));
  }

  reset(): void {
    this.load(this.engine.seed());
  }

  clear(): void {
    this.load({ root: null, nextId: 1 });
  }

  private load(m: TreeModel): void {
    this._model.set(m);
    this.clearError();
    this.player.load([]);
  }
}
