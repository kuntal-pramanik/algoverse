import { TestBed } from '@angular/core/testing';
import { QueensStore } from './queens-store';

describe('QueensStore', () => {
  let store: QueensStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [QueensStore] });
    store = TestBed.inject(QueensStore);
  });
  afterEach(() => store.player.dispose());

  it('loads default board and validates N', () => {
    expect(store.view()?.board.length).toBe(6);
    expect(store.setN('12')).toContain('4 to 8');
    expect(store.setN('abc')).toBeTruthy();
    expect(store.setN(5)).toBeNull();
    expect(store.n()).toBe(5);
    expect(store.view()?.board.length).toBe(5);
  });
});
