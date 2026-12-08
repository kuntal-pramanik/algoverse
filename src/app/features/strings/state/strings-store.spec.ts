import { TestBed } from '@angular/core/testing';
import { StringsStore } from './strings-store';

describe('StringsStore', () => {
  let store: StringsStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [StringsStore] });
    store = TestBed.inject(StringsStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with frames for the default input', () => {
    expect(store.algorithm()).toBe('naive');
    expect(store.player.total()).toBeGreaterThan(5);
    store.player.last();
    expect(store.view().matches).toEqual([10]);
  });

  it('validates user input', () => {
    expect(store.setInput('', 'A')).toContain('text');
    expect(store.setInput('ABC', 'ABCD')).toContain('longer');
    expect(store.setInput('A B', 'A')).toContain('Spaces');
    expect(store.setInput('AB$', 'A')).toContain('separators');
    expect(store.setInput('X'.repeat(40), 'X')).toContain('30');
    expect(store.setInput('ABCABC', 'BC')).toBeNull();
    store.player.last();
    expect(store.view().matches).toEqual([1, 4]);
  });

  it('accepts a modulus for rabin-karp and shortens text for manacher', () => {
    store.selectAlgorithm('rabin-karp');
    expect(store.setInput('ABCDE', 'CD', 1)).toContain('modulus');
    expect(store.setInput('ABCDE', 'CD', 13)).toBeNull();
    expect(store.modulus()).toBe(13);
    store.setInput('X'.repeat(25), 'X');
    store.selectAlgorithm('manacher');
    expect(store.text().length).toBeLessThanOrEqual(20);
    expect(store.needsPattern()).toBe(false);
  });
});
