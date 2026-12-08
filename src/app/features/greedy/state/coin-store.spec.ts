import { TestBed } from '@angular/core/testing';
import { CoinStore } from './coin-store';

describe('CoinStore', () => {
  let store: CoinStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [CoinStore] });
    store = TestBed.inject(CoinStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with valid default frames', () => {
    expect(store.error()).toBe('');
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.view()).toBeTruthy();
  });

  it('applies custom input and plays it', () => {
    expect(store.apply('1, 3, 4', 6, false)).toBe(true);
    expect(store.text()).toBe('1, 3, 4');
    store.player.last();
    expect(store.view().optimal?.count).toBe(2);
  });

  it('keeps the previous input and shows an error for invalid input', () => {
    const before = store.input();
    expect(store.apply('0', 6, false)).toBe(false);
    expect(store.error().length).toBeGreaterThan(0);
    expect(store.input()).toBe(before);
  });
});
