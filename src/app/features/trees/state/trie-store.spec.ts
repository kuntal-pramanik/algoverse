import { TestBed } from '@angular/core/testing';
import { TrieStore } from './trie-store';

describe('TrieStore', () => {
  let store: TrieStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [TrieStore] });
    store = TestBed.inject(TrieStore);
  });
  afterEach(() => store.player.dispose());

  it('inserts, searches, prefixes and deletes', () => {
    expect(store.insert('Team')).toBe(true);
    expect(store.words()).toContain('team');
    expect(store.search('team')).toBe(true);
    expect(store.prefix('te')).toBe(true);
    expect(store.remove('team')).toBe(true);
    expect(store.words()).not.toContain('team');
  });

  it('validates words and builds from a list', () => {
    expect(store.insert('hi there')).toBe(false);
    expect(store.error()).toContain('letters');
    expect(store.build('car, cart, cat')).toBe(true);
    expect(store.words()).toEqual(['car', 'cart', 'cat']);
    expect(store.build('ok, n0pe')).toBe(false);
  });
});
