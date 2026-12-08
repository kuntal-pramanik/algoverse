import { TestBed } from '@angular/core/testing';
import { inorderKeys } from '../services/binary-tree';
import { RedBlackStore } from './red-black-store';

describe('RedBlackStore', () => {
  let store: RedBlackStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [RedBlackStore] });
    store = TestBed.inject(RedBlackStore);
  });
  afterEach(() => store.player.dispose());

  it('renders tinted nodes and inserts', () => {
    expect(store.view().nodes.every((n) => n.tint === 'red' || n.tint === 'black')).toBe(true);
    expect(store.insert('35')).toBe(true);
    expect(inorderKeys(store.model().root)).toContain(35);
    expect(store.model().root!.color).toBe('black');
  });

  it('searches and validates', () => {
    expect(store.search('25')).toBe(true);
    expect(store.insert('-5')).toBe(false);
    expect(store.error()).toContain('between');
    expect(store.build('5, 4, 3, 2, 1')).toBe(true);
    expect(inorderKeys(store.model().root)).toEqual([1, 2, 3, 4, 5]);
  });
});
