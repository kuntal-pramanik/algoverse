import { TestBed } from '@angular/core/testing';
import { STRING_PRESETS } from '../../../data/mocks/strings';
import { STRING_ALGORITHMS, StringAlgorithmId } from '../models/strings';
import { StringsEngine, bruteMatches, brutePalindrome } from './strings-engine';

const MATCHERS = STRING_ALGORITHMS.filter((a) => a !== 'manacher') as StringAlgorithmId[];

const CASES: [string, string][] = [
  ['ABABDABACDABABCABAB', 'ABABCABAB'],
  ['AABAACAADAABAABA', 'AABA'],
  ['AAAAAAAAAB', 'AAAA'],
  ['HELLOWORLD', 'XYZ'],
  ['ABC', 'ABC'],
  ['GATTACAGATTACCAGATTACA', 'GATTACA'],
];

describe('StringsEngine', () => {
  let engine: StringsEngine;
  beforeEach(() => (engine = TestBed.inject(StringsEngine)));

  for (const id of MATCHERS) {
    it(`${id}: finds exactly the brute-force matches`, () => {
      for (const [text, pattern] of CASES) {
        const frames = engine.generate(id, text, pattern, 101);
        const last = frames.at(-1)!;
        expect(last.state.matches, `${id} ${text}/${pattern}`).toEqual(bruteMatches(text, pattern));
        expect(last.note).toContain('Done');
        const lines = engine.info(id).pseudocode.length;
        for (const f of frames) {
          expect(f.note.length).toBeGreaterThan(0);
          expect(f.line ?? -1).toBeLessThan(lines);
        }
      }
    });
  }

  it('rabin-karp reports spurious hits with a tiny modulus', () => {
    const preset = STRING_PRESETS.find((p) => p.modulus === 13)!;
    const frames = engine.generate('rabin-karp', preset.text, preset.pattern, 13);
    expect(frames.some((f) => f.note.startsWith('Spurious hit'))).toBe(true);
    expect(frames.at(-1)!.state.matches).toEqual(bruteMatches(preset.text, preset.pattern));
  });

  it('kmp builds the classic failure table', () => {
    const frames = engine.generate('kmp', 'ABABDABACDABABCABAB', 'ABABCABAB');
    const ready = frames.find((f) => f.note.startsWith('Failure table ready'))!;
    expect(ready.note).toContain('[0, 0, 1, 2, 0, 1, 2, 3, 4]');
  });

  it('kmp never moves backwards in the text (≤ 2n comparisons)', () => {
    const text = 'AAAAAAAAAAAAAAAAAAAB';
    const frames = engine.generate('kmp', text, 'AAAAB');
    expect(frames.at(-1)!.state.comparisons).toBeLessThanOrEqual(2 * text.length);
  });

  it('manacher finds the longest palindromic substring', () => {
    for (const s of ['BABCBABCBACCBA', 'FORGEEKSSKEEGFOR', 'ABCD', 'AA', 'RACECAR']) {
      const last = engine.generate('manacher', s, '').at(-1)!;
      const expected = brutePalindrome(s);
      expect(last.vars?.['length']).toBe(expected.length);
      expect(String(last.vars?.['answer']).length).toBe(expected.length);
      const ans = String(last.vars?.['answer']);
      expect(ans).toBe([...ans].reverse().join(''));
    }
  });

  it('z-algorithm row is P$T', () => {
    const frames = engine.generate('z-algorithm', 'ABCAB', 'AB');
    expect(frames[0].state.text.map((c) => c.value).join('')).toBe('AB$ABCAB');
  });
});
