import { TestBed } from '@angular/core/testing';
import { SortingStore } from './sorting-store';

describe('SortingStore', () => {
  let store: SortingStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SortingStore] });
    store = TestBed.inject(SortingStore);
  });

  afterEach(() => store.player.dispose());

  it('prepares frames for the default algorithm', () => {
    expect(store.algorithm()).toBe('bubble');
    expect(store.player.total()).toBeGreaterThan(1);
    expect(store.view().bars.length).toBe(store.input().length);
  });

  it('switches algorithm and regenerates', () => {
    store.selectAlgorithm('merge');
    expect(store.info().id).toBe('merge');
    store.player.last();
    const values = store.view().bars.map((b) => b.value);
    expect(values).toEqual([...store.input()].sort((a, b) => a - b));
  });

  it('accepts custom input and clamps size', () => {
    store.setCustom([5, 1, 4]);
    expect(store.input()).toEqual([5, 1, 4]);
    expect(store.size()).toBe(3);
    store.setSize(1000);
    expect(store.size()).toBe(48);
    store.setCustom([1]);
    expect(store.size()).toBe(48);
  });
});
