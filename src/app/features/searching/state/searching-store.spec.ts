import { TestBed } from '@angular/core/testing';
import { SearchingStore } from './searching-store';

describe('SearchingStore', () => {
  let store: SearchingStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SearchingStore] });
    store = TestBed.inject(SearchingStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with a present target and prepared frames', () => {
    expect(store.input()).toContain(store.target());
    expect(store.player.total()).toBeGreaterThan(1);
    store.player.last();
    expect(store.view().result).toBe(store.input().indexOf(store.target()));
  });

  it('switches algorithm and finds missing targets', () => {
    store.selectAlgorithm('binary');
    store.missingTarget();
    expect(store.input()).not.toContain(store.target());
    store.player.last();
    expect(store.view().result).toBeNull();
  });

  it('clamps size and regenerates sorted data', () => {
    store.setSize(100);
    expect(store.size()).toBe(24);
    expect(store.input().length).toBe(24);
    store.setPreset('uniform');
    const a = store.input();
    expect(a).toEqual([...a].sort((x, y) => x - y));
  });

  it('switches to data with duplicates for lower/upper bound', () => {
    store.selectAlgorithm('bounds');
    expect(store.duplicates()).toBe(true);
    expect(new Set(store.input()).size).toBeLessThan(store.input().length);
    expect(store.setCustom([5, 5, 2])).toContain('duplicates are kept');
    expect(store.input()).toEqual([2, 5, 5]);
    store.player.last();
    expect(store.view().bounds).toEqual({ lower: 1, upper: 3 });
    store.selectAlgorithm('binary');
    expect(new Set(store.input()).size).toBe(store.input().length);
  });

  it('accepts custom values, sorting and de-duplicating them', () => {
    expect(store.setCustom([9, 3, 9, 1])).toContain('Sorted');
    expect(store.input()).toEqual([1, 3, 9]);
    expect(store.input()).toContain(store.target());
    expect(store.setCustom([5])).toContain('at least two');
  });
});
