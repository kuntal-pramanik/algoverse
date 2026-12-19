import { SUFFIX_AUTOMATON, distinctSubstrings, suffixAutomaton, walk } from './suffix-automaton';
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

describe('suffix automaton', () => {
  const substrings = (s: string) => {
    const out = new Set<string>();
    for (let i = 0; i < s.length; i++)
      for (let j = i + 1; j <= s.length; j++) out.add(s.slice(i, j));
    return out;
  };

  it('accepts exactly the substrings and counts them', () => {
    let seed = 1;
    for (const alphabet of ['ab', 'abc'])
      for (let n = 1; n <= 9; n++)
        for (let rep = 0; rep < 6; rep++) {
          let text = '';
          for (let i = 0; i < n; i++)
            text += alphabet[(seed = (seed * 48271) % 2147483647) % alphabet.length];
          const st = suffixAutomaton(text);
          const subs = substrings(text);
          expect(distinctSubstrings(st), text).toBe(subs.size);
          expect(st.length).toBeLessThanOrEqual(Math.max(2, 2 * n - 1));
          for (const q of ['a', 'b', 'ab', 'ba', 'abc', 'cab', 'bb', 'aab', text, text + 'a'])
            expect(walk(st, q).ok, `${q} in ${text}`).toBe(subs.has(q));
        }
  });

  it('reports the count and the query on the last frame', () => {
    const v = SUFFIX_AUTOMATON.run({ text: 'abcbc', query: 'cbc' }).at(-1)!.vars!;
    expect(v['distinct']).toBe(12);
    expect(v['states']).toBe(8);
    expect(v['found']).toBe(true);
    expect(SUFFIX_AUTOMATON.run({ text: 'banana', query: 'nab' }).at(-1)!.vars!['found']).toBe(
      false,
    );
    expect(() => SUFFIX_AUTOMATON.run({ text: 'ab1', query: 'a' })).toThrow(/cannot be used/);
  });
});
