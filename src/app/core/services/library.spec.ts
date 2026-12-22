import { TestBed } from '@angular/core/testing';
import { LibraryService, MAX_MARKS, MAX_SAVES, decodeMarks, encodeMarks, runKey } from './library';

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

  it('keeps bookmarks per run, sorted by step', () => {
    const a = TestBed.inject(LibraryService);
    const run = runKey('quick', { values: '5,1,4', size: '' });
    expect(run).toBe('quick?values=5%2C1%2C4');
    expect(runKey('quick', { b: 2, a: 1 })).toBe(runKey('quick', { a: 1, b: 2 }));
    a.setBookmark(run, 12, 'pivot | moves');
    a.setBookmark(run, 3, '');
    a.setBookmark(run, 12, 'pivot moves');
    a.setBookmark('other', 1, 'x');
    a.removeBookmark('other', 1);
    TestBed.resetTestingModule();
    const b = TestBed.inject(LibraryService);
    b.init();
    expect(b.bookmarks(run)).toEqual([
      { step: 3, text: '' },
      { step: 12, text: 'pivot moves' },
    ]);
    expect(b.bookmarks('other')).toEqual([]);

    b.importBookmarks(run, [
      { step: 12, text: 'theirs' },
      { step: 20, text: 'end' },
    ]);
    expect(b.bookmarks(run).map((m) => m.text)).toEqual(['', 'pivot moves', 'end']);
    for (let i = 100; i < 100 + MAX_MARKS; i++) b.setBookmark(run, i, '');
    expect(b.bookmarks(run).length).toBe(MAX_MARKS);
  });

  it('writes and reads bookmarks as a link parameter', () => {
    const text = encodeMarks([
      { step: 4, text: 'a~b|c' },
      { step: 9, text: '' },
    ]);
    expect(text).toBe('4~a b c|9');
    expect(decodeMarks(text)).toEqual([
      { step: 4, text: 'a b c' },
      { step: 9, text: '' },
    ]);
    expect(decodeMarks('0|x~y|7~ok|7~twice')).toEqual([{ step: 7, text: 'twice' }]);
    expect(decodeMarks(null)).toEqual([]);
  });
});
