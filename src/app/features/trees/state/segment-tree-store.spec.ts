import { TestBed } from '@angular/core/testing';
import { SegmentTreeStore } from './segment-tree-store';

describe('SegmentTreeStore', () => {
  let store: SegmentTreeStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SegmentTreeStore] });
    store = TestBed.inject(SegmentTreeStore);
  });
  afterEach(() => store.player.dispose());

  it('queries and updates', () => {
    expect(store.query('2', '6')).toBe(true);
    expect(store.player.total()).toBeGreaterThan(2);
    expect(store.update('3', '10')).toBe(true);
    expect(store.model().values[3]).toBe(10);
  });

  it('validates ranges and custom arrays', () => {
    expect(store.query('5', '2')).toBe(false);
    expect(store.error()).toContain('left to right');
    expect(store.query('0', '99')).toBe(false);
    expect(store.build('1')).toBe(false);
    expect(store.build('1, 2, 3')).toBe(true);
    expect(store.n()).toBe(3);
    expect(store.model().tree[1]).toBe(6);
  });
});
