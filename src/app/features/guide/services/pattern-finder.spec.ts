import { TOPICS } from '../../../data/mocks/catalog';
import { PATTERNS } from '../../../data/mocks/patterns';
import { findPatterns } from './pattern-finder';

describe('problem patterns', () => {
  it('only point to existing topics', () => {
    const ids = new Set(TOPICS.map((t) => t.id));
    for (const p of PATTERNS) {
      expect(p.topics.length, p.id).toBeGreaterThan(1);
      expect(
        p.topics.filter((t) => !ids.has(t)),
        p.id,
      ).toEqual([]);
    }
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(PATTERNS.length);
  });

  it('recognise problems described in everyday words', () => {
    for (const [text, id] of [
      ['What is the longest substring without repeating characters?', 'sliding-window'],
      ['Find the cheapest route between two cities with road tolls.', 'shortest-path'],
      ['Merge all overlapping meetings in a calendar.', 'sort-sweep'],
      ['Return the k-th largest number in a stream.', 'heap'],
      ['In which order can I take the courses, given their prerequisites?', 'order'],
      ['Count the number of ways to climb the stairs.', 'dp-choice'],
      ['How similar are two words? Use insert, delete and replace.', 'dp-text'],
      ['Are the brackets balanced and correctly nested?', 'stack'],
      ['Generate all possible permutations of a list.', 'backtracking'],
      ['How many islands are on the map?', 'connectivity'],
      ['Lay cable to connect all villages at minimum cost.', 'connect-cheaply'],
      ['Ship packages within days: what is the smallest capacity?', 'binary-search'],
    ])
      expect(findPatterns(text, PATTERNS)[0]?.pattern.id, text).toBe(id);
  });

  it('say why, and stay silent when nothing fits', () => {
    const [hit] = findPatterns('a maze with the fewest moves', PATTERNS);
    expect(hit.because).toContain('maze');
    expect(hit.strength).toBe(1);
    expect(findPatterns('hello world', PATTERNS)).toEqual([]);
    expect(findPatterns('', PATTERNS)).toEqual([]);
  });
});
