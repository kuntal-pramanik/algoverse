import { TestBed } from '@angular/core/testing';
import { HashingStore } from './hashing-store';

describe('HashingStore', () => {
  let store: HashingStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [HashingStore] });
    store = TestBed.inject(HashingStore);
  });
  afterEach(() => store.player.dispose());

  it('starts with the demo insert ready to play', () => {
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.model().count).toBe(7);
    expect(store.code()[0]).toContain('mod m');
  });

  it('validates keys and sizes', () => {
    expect(store.insert('')).toContain('Type a key');
    expect(store.insert('abc')).toContain('whole');
    expect(store.insert('5000')).toContain('999');
    expect(store.setSize(2)).toContain('3 to 31');
    expect(store.setSize(12)).toBeNull();
    expect(store.notice()).toContain('not prime');
  });

  it('insert / search / delete update model and pseudocode', () => {
    store.setMode('linear');
    expect(store.mode()).toBe('linear');
    expect(store.insert('42')).toBeNull();
    store.search('42');
    expect(store.op()).toBe('search');
    expect(store.notice()).toContain('found');
    store.remove('42');
    expect(store.code()[1]).toContain('tombstone');
    store.search('42');
    expect(store.notice()).toContain('not in');
  });
});
