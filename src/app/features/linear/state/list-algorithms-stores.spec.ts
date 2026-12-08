import { TestBed } from '@angular/core/testing';
import { CycleStore, MergeListsStore } from './list-algorithms-stores';

describe('CycleStore', () => {
  it('detects a cycle on start and reloads', () => {
    TestBed.configureTestingModule({ providers: [CycleStore] });
    const s = TestBed.inject(CycleStore);
    expect(s.result()).toContain('index 3');
    s.load([1, 2, 3], -1);
    expect(s.result()).toBe('No cycle');
    expect(s.log().length).toBe(1);
    s.player.dispose();
  });
});

describe('MergeListsStore', () => {
  it('merges defaults and sorts custom input first', () => {
    TestBed.configureTestingModule({ providers: [MergeListsStore] });
    const s = TestBed.inject(MergeListsStore);
    expect(s.merged()).toEqual([1, 2, 3, 4, 7, 8, 9, 10, 12]);
    s.load([9, 1], [5]);
    expect(s.model().a).toEqual([1, 9]);
    expect(s.merged()).toEqual([1, 5, 9]);
    s.player.dispose();
  });
});
