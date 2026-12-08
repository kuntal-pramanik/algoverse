import { TestBed } from '@angular/core/testing';
import { HeapStore } from './heap-store';

describe('HeapStore', () => {
  let store: HeapStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [HeapStore] });
    store = TestBed.inject(HeapStore);
  });
  afterEach(() => store.player.dispose());

  it('inserts and extracts from a min-heap', () => {
    expect(store.kind()).toBe('min');
    expect(store.insert('1')).toBe(true);
    expect(store.model().items[0].value).toBe(1);
    expect(store.extract()).toBe(true);
    expect(store.model().items[0].value).not.toBe(1);
  });

  it('switches to max-heap by re-heapifying', () => {
    store.setKind('max');
    expect(store.kind()).toBe('max');
    const top = store.model().items[0].value;
    expect(top).toBe(Math.max(...store.model().items.map((i) => i.value)));
  });

  it('builds from user input and validates', () => {
    expect(store.build('5 3 8 1')).toBe(true);
    expect(store.model().items[0].value).toBe(1);
    expect(store.build('')).toBe(false);
    expect(store.error()).toContain('at least');
  });
});
