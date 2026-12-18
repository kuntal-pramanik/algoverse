import { TestBed } from '@angular/core/testing';
import { ProgressService } from './progress';

describe('ProgressService', () => {
  beforeEach(() => localStorage.clear());

  it('tracks visited topics and persists them', () => {
    const a = TestBed.inject(ProgressService);
    a.markVisited('bubble');
    a.markVisited('bubble');
    a.markVisited('stack');
    expect(a.count()).toBe(2);
    expect(a.last()).toBe('stack');
    expect(a.recent()).toEqual(['stack', 'bubble']);
    a.markVisited('bubble');
    expect(a.recent()).toEqual(['bubble', 'stack']);
    expect(a.isVisited('bubble')).toBe(true);

    TestBed.resetTestingModule();
    const b = TestBed.inject(ProgressService);
    b.init();
    expect(b.count()).toBe(2);
    b.reset();
    expect(b.count()).toBe(0);
  });
});
