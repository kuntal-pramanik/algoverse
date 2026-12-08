import { parseNumberList, randomArray, seededRandom, shuffle } from './seeded-random';

describe('seeded-random', () => {
  it('is deterministic', () => {
    expect(randomArray(5, 1, 100, 3)).toEqual(randomArray(5, 1, 100, 3));
    const r = seededRandom(1);
    const v = r();
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  });

  it('shuffle keeps items', () => {
    expect([...shuffle([1, 2, 3, 4, 5])].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('parses number lists', () => {
    expect(parseNumberList('5, 3 ;9 x 2.6')).toEqual([5, 3, 9, 3]);
  });
});
