import { REVERSE_K_GROUP } from './reverse-k-group';

describe('linear scenarios', () => {
  it('reverses full groups and keeps a short rest', () => {
    const run = (list: string, k: number) =>
      REVERSE_K_GROUP.run({ list, k: String(k) }).at(-1)!.vars!['result'];
    expect(run('1 2 3 4 5 6 7 8', 3)).toBe('3 2 1 6 5 4 7 8');
    expect(run('1 2 3 4', 2)).toBe('2 1 4 3');
    expect(run('1 2 3', 1)).toBe('1 2 3');
    expect(run('1 2 3', 3)).toBe('3 2 1');
    expect(run('1 2 3', 5)).toBe('1 2 3');
  });
});
