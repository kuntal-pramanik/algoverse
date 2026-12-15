import { fuzzyWord, typoDistance, words } from './fuzzy';

describe('fuzzy words', () => {
  it('counts wrong, missing, extra and swapped letters', () => {
    expect(typoDistance('heap', 'heap', 2)).toBe(0);
    expect(typoDistance('haep', 'heap', 2)).toBe(1);
    expect(typoDistance('hep', 'heap', 2)).toBe(1);
    expect(typoDistance('heaps', 'heap', 2)).toBe(1);
    expect(typoDistance('stack', 'graph', 2)).toBe(3);
  });

  it('accepts the beginning of a word, but no slips in short ones', () => {
    expect(fuzzyWord('dijsk', 'dijkstra')).toBe(1);
    expect(fuzzyWord('fibonaci', 'fibonacci')).toBe(1);
    expect(fuzzyWord('bst', 'bst')).toBe(0);
    expect(fuzzyWord('bsx', 'bst')).toBe(Infinity);
    expect(fuzzyWord('queue', 'stack')).toBe(Infinity);
  });

  it('splits titles into words', () => {
    expect(words("Dijkstra's B+ Tree (two-pointer)")).toEqual([
      'dijkstra',
      's',
      'b+',
      'tree',
      'two',
      'pointer',
    ]);
  });
});
