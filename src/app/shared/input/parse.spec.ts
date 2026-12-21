import { InputError, parseInts, parseOneInt, parseText } from './parse';

describe('input parsing', () => {
  it('reads lists of whole numbers', () => {
    expect(parseInts('5, 3  -8;2')).toEqual([5, 3, -8, 2]);
  });

  it('explains what is wrong with a list', () => {
    expect(() => parseInts('')).toThrow(InputError);
    expect(() => parseInts('1', { minCount: 2 })).toThrow(/at least 2/);
    expect(() => parseInts('1 2 3', { maxCount: 2 })).toThrow(/at most 2/);
    expect(() => parseInts('1, x')).toThrow(/"x" is not a whole number/);
    expect(() => parseInts('1, 50', { hi: 9 })).toThrow(/between -999 and 9/);
  });

  it('reads single numbers and text', () => {
    expect(parseOneInt(' 7 ', 'k', 1, 9)).toBe(7);
    expect(() => parseOneInt('', 'k', 1, 9)).toThrow(/value for k/);
    expect(() => parseOneInt('10', 'k', 1, 9)).toThrow(/between 1 and 9/);
    expect(parseText(' abc ', 'word', 5)).toBe('abc');
    expect(() => parseText('abcdef', 'word', 5)).toThrow(/at most 5/);
    expect(() => parseText('a1', 'word', 5, /[a-z]/)).toThrow(/"1" cannot be used/);
  });
});
