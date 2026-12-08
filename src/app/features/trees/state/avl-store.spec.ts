import { TestBed } from '@angular/core/testing';
import { inorderKeys } from '../services/binary-tree';
import { AvlStore } from './avl-store';

describe('AvlStore', () => {
  let store: AvlStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [AvlStore] });
    store = TestBed.inject(AvlStore);
  });
  afterEach(() => store.player.dispose());

  it('inserts and deletes with balance info in the view', () => {
    expect(store.view().nodes[0].sub).toContain('bf');
    expect(store.insert('27')).toBe(true);
    expect(inorderKeys(store.model().root)).toContain(27);
    expect(store.remove('27')).toBe(true);
    expect(inorderKeys(store.model().root)).not.toContain(27);
  });

  it('builds from a custom list and validates', () => {
    expect(store.build('1, 2, 3, 4, 5, 6, 7')).toBe(true);
    expect(store.model().root!.height).toBe(3);
    expect(store.insert('abc')).toBe(false);
    expect(store.error()).toContain('whole number');
  });
});
