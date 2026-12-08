import { TestBed } from '@angular/core/testing';
import { TechniquesStore } from './techniques-store';

describe('TechniquesStore', () => {
  let store: TechniquesStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [TechniquesStore] });
    store = TestBed.inject(TechniquesStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with the default two-pointer demo ready to play', () => {
    expect(store.mode()).toBe('pair-sum');
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.error()).toBe('');
  });

  it('switches technique and mode with defaults', () => {
    store.selectTechnique('monotonic-stack');
    expect(store.mode()).toBe('next-greater');
    store.selectMode('histogram');
    expect(store.config().id).toBe('histogram');
    expect(store.form().input).toBe(store.config().defaultInput);
    store.player.last();
    expect(store.view().bars?.length).toBe(8);
  });

  it('validates user input with friendly errors', () => {
    expect(store.apply({ input: '1, x, 3', param: '4', extra: '' })).toBe(false);
    expect(store.error()).toContain('"x" is not a whole number');
    store.selectTechnique('dutch-flag');
    expect(store.apply({ input: '0, 1, 5', param: '', extra: '' })).toBe(false);
    expect(store.error()).toContain('Only 0, 1 and 2');
    store.selectTechnique('sliding-window');
    expect(store.apply({ input: '1, 2, 3', param: '9', extra: '' })).toBe(false);
    expect(store.error()).toContain('between 1 and 3');
    store.selectTechnique('prefix-sum');
    expect(store.apply({ input: '1, 2, 3', param: '', extra: '0-5' })).toBe(false);
    expect(store.error()).toContain('past the last index 2');
    expect(store.apply({ input: '1, 2, 3', param: '', extra: '0-2' })).toBe(true);
    expect(store.error()).toBe('');
  });

  it('sorts input for the pair-sum mode and says so', () => {
    expect(store.apply({ input: '9, 1, 5', param: '10', extra: '' })).toBe(true);
    expect(store.notice()).toContain('Sorted');
    expect(store.form().input).toBe('1, 5, 9');
  });

  it('randomizes into a valid input', () => {
    for (const id of [
      'two-pointers',
      'sliding-window',
      'prefix-sum',
      'kadane',
      'dutch-flag',
      'monotonic-stack',
    ] as const) {
      store.selectTechnique(id);
      for (const m of store.modes()) {
        store.selectMode(m.id);
        store.randomize();
        expect(store.error(), `${id}/${m.id}`).toBe('');
      }
    }
  });
});
