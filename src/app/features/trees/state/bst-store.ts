import { Injectable, inject } from '@angular/core';
import { freshSeed, randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { Traversal, TreeModel, TreeState } from '../models/tree';
import { size } from '../services/binary-tree';
import { BST_CODE, BST_MAX_NODES, BstEngine } from '../services/bst-engine';
import { TreeOpStore } from './op-store';

/** Binary search tree page state. */
@Injectable()
export class BstStore extends TreeOpStore<TreeModel> {
  private readonly engine: BstEngine;

  constructor() {
    const engine = inject(BstEngine);
    super(engine.seed(), BST_CODE.insert);
    this.engine = engine;
  }

  protected render(m: TreeModel): TreeState {
    return this.engine.view(m);
  }

  insert(text: string): boolean {
    const key = this.int(text, 'key', 0, 999);
    if (key === null) return false;
    if (size(this.model().root) >= BST_MAX_NODES)
      return this.fail(
        `The tree is full for this screen (${BST_MAX_NODES} nodes). Delete a node or reset.`,
      );
    this.apply(this.engine.insert(this.model(), key));
    return true;
  }

  search(text: string): boolean {
    const key = this.int(text, 'key', 0, 999);
    if (key === null) return false;
    this.apply(this.engine.search(this.model(), key));
    return true;
  }

  remove(text: string): boolean {
    const key = this.int(text, 'key', 0, 999);
    if (key === null) return false;
    if (!this.model().root) return this.fail('The tree is empty – insert something first.');
    this.apply(this.engine.delete(this.model(), key));
    return true;
  }

  extreme(which: 'min' | 'max'): void {
    this.apply(this.engine.extreme(this.model(), which));
  }

  traverse(kind: Traversal): void {
    this.apply(this.engine.traverse(this.model(), kind));
  }

  /** Builds a fresh tree from the user's own list (inserted left to right). */
  build(text: string): boolean {
    const keys = this.intList(text, 1, BST_MAX_NODES, 0, 999);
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
