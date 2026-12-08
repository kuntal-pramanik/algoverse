import {
  parseActivities,
  parseCoins,
  parseHuffmanText,
  parseJobs,
  parseKnapsack,
} from './greedy-parse';

describe('greedy-parse', () => {
  it('parses activities with and without names', () => {
    const r = parseActivities('A 1-4, 3-5\nC:0-6');
    expect(r.ok && r.value).toEqual([
      { id: 'A', start: 1, end: 4 },
      { id: 'B', start: 3, end: 5 },
      { id: 'C', start: 0, end: 6 },
    ]);
    expect(parseActivities('A 4-2, B 1-2').ok).toBe(false);
    expect(parseActivities('A 1-2').ok).toBe(false);
    const dup = parseActivities('A 1-2, A 3-4');
    expect(!dup.ok && dup.error).toContain('twice');
  });

  it('parses knapsack items and capacity', () => {
    const r = parseKnapsack('10/60, B=20/100', 50);
    expect(r.ok && r.value.items.map((i) => i.id)).toEqual(['A', 'B']);
    expect(parseKnapsack('10/60', 0).ok).toBe(false);
    expect(parseKnapsack('0/5', 10).ok).toBe(false);
    expect(parseKnapsack('ten/60', 10).ok).toBe(false);
  });

  it('validates huffman text', () => {
    expect(parseHuffmanText('abracadabra').ok).toBe(true);
    expect(parseHuffmanText('').ok).toBe(false);
    expect(parseHuffmanText('x'.repeat(61)).ok).toBe(false);
  });

  it('parses jobs', () => {
    const r = parseJobs('J1 2 100, 1 19');
    expect(r.ok && r.value).toEqual([
      { id: 'J1', deadline: 2, profit: 100 },
      { id: 'J2', deadline: 1, profit: 19 },
    ]);
    expect(parseJobs('J1 0 5').ok).toBe(false);
  });

  it('parses coins and dedupes', () => {
    const r = parseCoins('1 5 5 10', 63);
    expect(r.ok && r.value.coins).toEqual([1, 5, 10]);
    expect(parseCoins('1, 2.5', 4).ok).toBe(false);
    expect(parseCoins('1', 1000).ok).toBe(false);
  });
});
