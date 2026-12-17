import { decodeGrid, encodeCells } from './grid-codec';

describe('grid codec', () => {
  it('round-trips a grid', () => {
    const cells = [0, 0, 1, 1, 2, 0];
    expect(encodeCells(cells)).toBe('2e2w1h1e');
    expect(decodeGrid(2, 3, '2e2w1h1e', 0, 5)).toEqual({
      rows: 2,
      cols: 3,
      cells,
      start: 0,
      end: 5,
    });
  });

  it('rejects anything that is not a full, playable grid', () => {
    for (const text of ['', '6x', '5e', '7e', '9999e', 'e6'])
      expect(decodeGrid(2, 3, text, 0, 5)).toBeNull();
    expect(decodeGrid(2, 3, '6e', 0, 0)).toBeNull();
    expect(decodeGrid(2, 3, '6e', 0, 6)).toBeNull();
    expect(decodeGrid(2, 3, '6e', NaN, 1)).toBeNull();
    expect(decodeGrid(2, 3, '1w5e', 0, 5)).toBeNull();
  });
});
