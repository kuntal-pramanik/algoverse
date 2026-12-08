import { TestBed } from '@angular/core/testing';
import { KnapsackStore } from './knapsack-store';

describe('KnapsackStore', () => {
  let store: KnapsackStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [KnapsackStore] });
    store = TestBed.inject(KnapsackStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with valid default frames', () => {
    expect(store.error()).toBe('');
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.view()).toBeTruthy();
  });

  it('applies custom input and plays it', () => {
    expect(store.apply('5/50, 10/60', 8, false)).toBe(true);
    expect(store.text()).toBe('5/50, 10/60');
    store.player.last();
    expect(store.view().total).toBeCloseTo(68);
  });

  it('keeps the previous input and shows an error for invalid input', () => {
    const before = store.input();
    expect(store.apply('abc', 8, false)).toBe(false);
    expect(store.error().length).toBeGreaterThan(0);
    expect(store.input()).toBe(before);
  });
});
