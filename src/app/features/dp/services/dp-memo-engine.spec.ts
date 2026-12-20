import { TestBed } from '@angular/core/testing';
import { DP_DEFAULT_INPUT } from '../../../data/mocks/dp';
import { DpEngine } from './dp-engine';
import { DpMemoEngine, MEMO_INFO } from './dp-memo-engine';

describe('DpMemoEngine', () => {
  let memo: DpMemoEngine;
  let table: DpEngine;
  beforeEach(() => {
    memo = TestBed.inject(DpMemoEngine);
    table = TestBed.inject(DpEngine);
  });

  it('finds Fibonacci numbers with 2n − 1 calls', () => {
    for (const [n, f] of [
      [2, 1],
      [3, 2],
      [10, 55],
      [25, 75025],
    ]) {
      const last = memo.fibonacci(n).at(-1)!;
      expect(last.vars?.['result']).toBe(f);
      expect(last.vars?.['calls']).toBe(2 * n - 1);
      expect(last.calls?.size).toBe(2 * n - 1);
    }
    expect(memo.fibonacci(10).at(-1)!.state.answer).toContain('instead of 177 ');
  });

  it('agrees with the table version of LCS', () => {
    for (const [a, b] of [
      ['ABCBDAB', 'BDCABA'],
      ['KITTEN', 'SITTING'],
      ['AAAA', 'AA'],
      ['ABC', 'XYZ'],
      ['ABCDEFGHIJ', 'JIHGFEDCBA'],
    ]) {
      const input = { ...DP_DEFAULT_INPUT, a, b };
      expect(memo.generate('lcs', input).at(-1)!.state.answer).toBe(
        table.generate('lcs', input).at(-1)!.state.answer,
      );
    }
  });

  it('records a consistent call stack and valid frames', () => {
    for (const id of ['fibonacci', 'lcs'] as const) {
      const frames = memo.generate(id, DP_DEFAULT_INPUT);
      for (const f of frames) {
        expect(f.note).toBeTruthy();
        expect(f.line).toBeLessThan(MEMO_INFO[id].pseudocode.length);
        expect(f.calls).toBeTruthy();
      }
      expect(frames.at(-1)!.calls!.stack).toEqual([]);
      expect(frames.some((f) => f.calls!.stack.length > 3)).toBe(true);
      expect(frames.some((f) => f.note.includes('already solved'))).toBe(true);
    }
  });
});
