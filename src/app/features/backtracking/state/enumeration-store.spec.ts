import { TestBed } from '@angular/core/testing';
import { EnumerationStore } from './enumeration-store';

describe('EnumerationStore', () => {
  let store: EnumerationStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [EnumerationStore] });
    store = TestBed.inject(EnumerationStore);
  });
  afterEach(() => store.player.dispose());

  it('switches mode and validates items', () => {
    expect(store.code()[0]).toContain('explore');
    store.setMode('permutations');
    expect(store.code()[0]).toContain('permute');
    expect(store.setItems('1, 1')).toContain('different');
    expect(store.setItems('1,2,3,4,5')).toContain('at most 4');
    expect(store.setItems('7, 8')).toBeNull();
    store.player.last();
    expect(store.view()?.results).toEqual(['[7, 8]', '[8, 7]']);
  });
});
