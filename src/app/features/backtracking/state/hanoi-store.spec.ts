import { TestBed } from '@angular/core/testing';
import { HanoiStore } from './hanoi-store';

describe('HanoiStore', () => {
  let store: HanoiStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [HanoiStore] });
    store = TestBed.inject(HanoiStore);
  });
  afterEach(() => store.player.dispose());

  it('starts with all disks on peg A and validates input', () => {
    expect(store.view()?.pegs[0]).toEqual([3, 2, 1]);
    expect(store.setDisks(0)).toBeTruthy();
    expect(store.setDisks(9)).toContain('1 to 7');
    expect(store.setDisks(4)).toBeNull();
    store.player.last();
    expect(store.view()?.moves).toBe(15);
  });
});
