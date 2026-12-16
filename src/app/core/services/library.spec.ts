import { TestBed } from '@angular/core/testing';
import { LibraryService, MAX_SAVES } from './library';

describe('LibraryService', () => {
  beforeEach(() => localStorage.clear());

  it('keeps favourites, notes and saved inputs for the next visit', () => {
    const a = TestBed.inject(LibraryService);
    expect(a.toggleFavourite('bfs')).toBe(true);
    a.toggleFavourite('dfs');
    expect(a.favourites()).toEqual(['dfs', 'bfs']);
    expect(a.toggleFavourite('dfs')).toBe(false);
    a.setNote('bfs', 'queue!');
    a.setNote('dfs', '   ');
    a.save('bfs', '  My graph ', 'edges=A-B');
    a.save('bfs', '', 'edges=A-C');
    a.removeSave(2);
    TestBed.resetTestingModule();
    const b = TestBed.inject(LibraryService);
    b.init();
    expect([b.favourites(), b.note('bfs'), b.note('dfs')]).toEqual([['bfs'], 'queue!', '']);
    expect(b.savesOf('bfs')).toEqual([
      { id: 1, topicId: 'bfs', name: 'My graph', query: 'edges=A-B' },
    ]);
    expect(b.savesOf('dfs')).toEqual([]);
  });

  it('limits the number of saves and ignores broken data', () => {
    const s = TestBed.inject(LibraryService);
    for (let i = 0; i < MAX_SAVES + 5; i++) s.save('x', `${i}`, '');
    expect(s.saves().length).toBe(MAX_SAVES);
    expect(s.saves()[0].name).toBe(String(MAX_SAVES + 4));
    for (const bad of ['{', 'null', '{"favourites":3,"notes":[1],"saves":[{}]}']) {
      localStorage.setItem('dsa-library', bad);
      s.init();
      expect([s.favourites(), s.saves()]).toEqual([[], []]);
    }
  });
});
