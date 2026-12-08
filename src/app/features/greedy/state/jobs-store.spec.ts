import { TestBed } from '@angular/core/testing';
import { JobsStore } from './jobs-store';

describe('JobsStore', () => {
  let store: JobsStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [JobsStore] });
    store = TestBed.inject(JobsStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with valid default frames', () => {
    expect(store.error()).toBe('');
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.view()).toBeTruthy();
  });

  it('applies custom input and plays it', () => {
    expect(store.apply('J1 1 10, J2 1 20', undefined, false)).toBe(true);
    expect(store.text()).toBe('J1 1 10, J2 1 20');
    store.player.last();
    expect(store.view().profit).toBe(20);
  });

  it('keeps the previous input and shows an error for invalid input', () => {
    const before = store.input();
    expect(store.apply('J1 x 1', undefined, false)).toBe(false);
    expect(store.error().length).toBeGreaterThan(0);
    expect(store.input()).toBe(before);
  });
});
