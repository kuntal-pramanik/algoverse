import { TestBed } from '@angular/core/testing';
import { UnionFindStore } from './union-find-store';

describe('UnionFindStore', () => {
  let store: UnionFindStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [UnionFindStore] });
    store = TestBed.inject(UnionFindStore);
  });
  afterEach(() => store.player.dispose());

  it('merges sets and counts them', () => {
    const before = store.sets();
    expect(store.union('3', '9')).toBe(true);
    expect(store.sets()).toBe(before - 1);
    expect(store.find('9')).toBe(true);
  });

  it('validates and resizes', () => {
    expect(store.union('3', '42')).toBe(false);
    expect(store.error()).toContain('between');
    expect(store.resize('5')).toBe(true);
    expect(store.n()).toBe(5);
    expect(store.sets()).toBe(5);
    expect(store.resize('1')).toBe(false);
  });
});
