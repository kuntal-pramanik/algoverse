import { TestBed } from '@angular/core/testing';
import { HuffmanStore } from './huffman-store';

describe('HuffmanStore', () => {
  let store: HuffmanStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [HuffmanStore] });
    store = TestBed.inject(HuffmanStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with valid default frames', () => {
    expect(store.error()).toBe('');
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.view()).toBeTruthy();
  });

  it('applies custom input and plays it', () => {
    expect(store.apply('aab', undefined, false)).toBe(true);
    expect(store.text()).toBe('aab');
    store.player.last();
    expect(store.view().codes.length).toBe(2);
  });

  it('keeps the previous input and shows an error for invalid input', () => {
    const before = store.input();
    expect(store.apply('', undefined, false)).toBe(false);
    expect(store.error().length).toBeGreaterThan(0);
    expect(store.input()).toBe(before);
  });
});
