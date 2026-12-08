import { TestBed } from '@angular/core/testing';
import { DpStore } from './dp-store';

describe('DpStore', () => {
  let store: DpStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [DpStore] });
    store = TestBed.inject(DpStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with fibonacci frames', () => {
    expect(store.algorithm()).toBe('fibonacci');
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.view().table.length).toBe(1);
  });

  it('uses per-algorithm inputs', () => {
    store.selectAlgorithm('edit-distance');
    expect(store.input().a).toBe('KITTEN');
    store.selectAlgorithm('lcs');
    expect(store.input().a).toBe('ABCBDAB');
  });

  it('applies new input and regenerates', () => {
    store.selectAlgorithm('fibonacci');
    store.apply({ ...store.input(), n: 5 });
    store.player.last();
    expect(store.view().table[0][5].value).toBe(5);
    store.reset();
    expect(store.input().n).toBe(10);
  });
});
