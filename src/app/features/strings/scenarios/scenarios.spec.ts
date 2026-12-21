import { AHO_CORASICK } from './aho-corasick';
import { STRING_HASHING } from './string-hashing';
import { SUFFIX_ARRAY } from './suffix-array';

describe('string scenarios', () => {
  it('Aho-Corasick finds every occurrence of every pattern', () => {
    for (const [patterns, text] of [
      ['he, she, his, hers', 'ushers'],
      ['a, ab, bab, bc, bca, c, caa', 'abccab'],
      ['aa, aaa', 'aaaaa'],
      ['x', 'abc'],
    ]) {
      const want: string[] = [];
      for (const p of patterns.split(', '))
        for (let i = 0; i + p.length <= text.length; i++)
          if (text.startsWith(p, i)) want.push(`${p}@${i}`);
      const got = AHO_CORASICK.run({ patterns, text }).at(-1)!.vars!['matches'] as string;
      expect(got.split(' ').filter(Boolean).sort()).toEqual(want.sort());
    }
    expect(() => AHO_CORASICK.run({ patterns: '', text: 'a' })).toThrow();
  });

  it('suffix array matches naive sorting and finds the pattern', () => {
    for (const text of ['banana', 'mississippi', 'aaaa', 'z', 'abcabc']) {
      const sa = [...text]
        .map((_, i) => i)
        .sort((a, b) => (text.slice(a) < text.slice(b) ? -1 : 1));
      const find = text.slice(0, 2);
      const vars = SUFFIX_ARRAY.run({ text, find }).at(-1)!.vars!;
      expect(vars['SA']).toBe(sa.join(' '));
      const hits = [...text].map((_, i) => i).filter((i) => text.startsWith(find, i));
      expect(vars['matches']).toBe(hits.join(' '));
    }
  });

  it('string hashing tells equal and different substrings apart', () => {
    const eq = (first: string, second: string) =>
      STRING_HASHING.run({ text: 'abcabxabcd', first, second }).at(-1)!.vars!['equal'];
    expect(eq('0-2', '6-8')).toBe(true);
    expect(eq('0-3', '6-9')).toBe(false);
    expect(eq('0-1', '6-8')).toBe(false);
    expect(() => eq('0-1', '6-10')).toThrow(/inside 0-9/);
  });
});
