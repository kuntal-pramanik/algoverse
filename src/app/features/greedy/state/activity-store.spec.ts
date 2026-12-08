import { TestBed } from '@angular/core/testing';
import { ActivityStore } from './activity-store';

describe('ActivityStore', () => {
  let store: ActivityStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ActivityStore] });
    store = TestBed.inject(ActivityStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with valid default frames', () => {
    expect(store.error()).toBe('');
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.view()).toBeTruthy();
  });

  it('applies custom input and plays it', () => {
    expect(store.apply('A 0-2, B 1-3, C 2-4', undefined, false)).toBe(true);
    expect(store.text()).toBe('A 0-2, B 1-3, C 2-4');
    store.player.last();
    expect(store.view().selected).toEqual(['A', 'C']);
  });

  it('keeps the previous input and shows an error for invalid input', () => {
    const before = store.input();
    expect(store.apply('A 5-1', undefined, false)).toBe(false);
    expect(store.error().length).toBeGreaterThan(0);
    expect(store.input()).toBe(before);
  });
});
