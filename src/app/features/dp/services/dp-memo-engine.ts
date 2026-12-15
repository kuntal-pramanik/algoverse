import { Injectable } from '@angular/core';
import { CallTracker } from '../../../shared/player/calls';
import { AlgorithmInfo, Frame } from '../../../shared/player/frame';
import { DpAlgorithmId, DpInput, DpState, MemoDpAlgorithmId } from '../models/dp';
import { GridTracer, clamp, clean, range } from './grid-tracer';

export const MEMO_INFO: Readonly<Record<MemoDpAlgorithmId, AlgorithmInfo>> = {
  fibonacci: {
    id: 'fibonacci',
    name: 'Fibonacci (memoization)',
    pseudocode: [
      'fib(n):',
      '  if n ≤ 1: return n',
      '  if memo[n] is known: return memo[n]',
      '  memo[n] ← fib(n − 1) + fib(n − 2)',
      '  return memo[n]',
    ],
  },
  lcs: {
    id: 'lcs',
    name: 'Longest Common Subsequence (memoization)',
    pseudocode: [
      'lcs(i, j):  ▸ first i letters of a, first j of b',
      '  if i = 0 or j = 0: return 0',
      '  if memo[i][j] is known: return memo[i][j]',
      '  if a[i − 1] = b[j − 1]: memo[i][j] ← lcs(i − 1, j − 1) + 1',
      '  else memo[i][j] ← max(lcs(i − 1, j), lcs(i, j − 1))',
      '  return memo[i][j]',
    ],
  },
};

export const hasMemo = (id: DpAlgorithmId): id is MemoDpAlgorithmId => id in MEMO_INFO;

/**
 * Top-down dynamic programming: plain recursion plus a memo table. Every frame carries the call
 * stack and recursion tree, so the learner sees which branches the memo cuts off.
 */
@Injectable({ providedIn: 'root' })
export class DpMemoEngine {
  generate(id: MemoDpAlgorithmId, input: DpInput): Frame<DpState>[] {
    return id === 'fibonacci'
      ? this.fibonacci(clamp(input.n, 2, 25))
      : this.lcs(clean(input.a), clean(input.b));
  }

  fibonacci(n: number): Frame<DpState>[] {
    const calls = new CallTracker();
    const t = new GridTracer(1, n + 1, ['memo'], range(0, n).map(String), calls);
    const memo = new Array<number | undefined>(n + 1).fill(undefined);
    let count = 0;
    let hits = 0;
    t.snap(
      `Goal: F(${n}), top-down. We start from the question and let recursion ask for smaller answers. Each answer is written into the memo, so it is never worked out twice.`,
      0,
      { n },
    );
    const fib = (k: number): number => {
      calls.enter(`fib(${k})`, String(k));
      count++;
      t.mark([0, k, 'active']);
      if (k <= 1) {
        t.set(0, k, k, 'visited');
        t.snap(`fib(${k}) is a base case: return ${k}.`, 1, { n: k, calls: count });
        calls.exit(String(k));
        return k;
      }
      const known = memo[k];
      if (known !== undefined) {
        hits++;
        t.mark([0, k, 'found']);
        t.snap(
          `fib(${k}) was already solved: memo[${k}] = ${known}. Return it at once – the whole branch below is skipped.`,
          2,
          { n: k, calls: count, 'memo hits': hits },
        );
        calls.exit(`${known} (from the memo)`);
        return known;
      }
      t.snap(
        `memo[${k}] is empty, so fib(${k}) has to ask for fib(${k - 1}) first, then fib(${k - 2}).`,
        3,
        { n: k, calls: count },
      );
      const a = fib(k - 1);
      const b = fib(k - 2);
      memo[k] = a + b;
      t.set(0, k, a + b);
      t.mark([0, k - 1, 'compare'], [0, k - 2, 'compare'], [0, k, 'new']);
      t.snap(
        `Both answers are back: memo[${k}] = ${a} + ${b} = ${a + b}. Store it and return.`,
        4,
        { n: k, [`memo[${k}]`]: `${a} + ${b} = ${a + b}`, calls: count },
      );
      calls.exit(String(a + b));
      return a + b;
    };
    const result = fib(n);
    // plain recursion makes 2·F(n + 1) − 1 calls
    const prev = memo[n - 1] ?? 1;
    const plain = 2 * (result + prev) - 1;
    t.base[0][n] = 'path';
    t.answer = `F(${n}) = ${result} – ${count} calls with a memo instead of ${plain.toLocaleString('en-US')} without one.`;
    return t.done(
      `Done: F(${n}) = ${result} in ${count} calls (${hits} answered by the memo). Time O(n) instead of exponential.`,
      4,
      { n, result, calls: count, 'memo hits': hits },
    );
  }

  lcs(a: string, b: string): Frame<DpState>[] {
    const n = a.length;
    const m = b.length;
    const calls = new CallTracker();
    const t = new GridTracer(n + 1, m + 1, ['∅', ...a], ['∅', ...b], calls);
    const memo = Array.from({ length: n + 1 }, () =>
      new Array<number | undefined>(m + 1).fill(undefined),
    );
    let count = 0;
    let hits = 0;
    t.snap(
      `Goal: the longest common subsequence of "${a}" and "${b}", top-down. lcs(i, j) answers for the first i and first j letters; we ask for lcs(${n}, ${m}) and recursion asks for the smaller ones it needs.`,
      0,
      { n, m },
    );
    const lcs = (i: number, j: number): number => {
      calls.enter(`lcs(${i}, ${j})`, `${i},${j}`);
      count++;
      t.mark([i, j, 'active']);
      if (i === 0 || j === 0) {
        t.set(i, j, 0, 'visited');
        t.snap(`lcs(${i}, ${j}): one string is empty, so nothing is in common → 0.`, 1, {
          i,
          j,
          calls: count,
        });
        calls.exit('0');
        return 0;
      }
      const known = memo[i][j];
      if (known !== undefined) {
        hits++;
        t.mark([i, j, 'found']);
        t.snap(
          `lcs(${i}, ${j}) was already solved: the memo says ${known}. Return it – no need to explore that branch again.`,
          2,
          { i, j, calls: count, 'memo hits': hits },
        );
        calls.exit(`${known} (from the memo)`);
        return known;
      }
      const x = a[i - 1];
      const y = b[j - 1];
      let best: number;
      if (x === y) {
        t.snap(
          `'${x}' = '${y}' – use the pair and ask for the rest: lcs(${i - 1}, ${j - 1}) + 1.`,
          3,
          { i, j, calls: count },
        );
        best = lcs(i - 1, j - 1) + 1;
        t.mark([i - 1, j - 1, 'compare'], [i, j, 'new']);
        t.set(i, j, best, 'default', '↖');
      } else {
        t.snap(
          `'${x}' ≠ '${y}' – drop one of them: ask for lcs(${i - 1}, ${j}) and then lcs(${i}, ${j - 1}), and keep the better one.`,
          4,
          { i, j, calls: count },
        );
        const up = lcs(i - 1, j);
        const left = lcs(i, j - 1);
        best = Math.max(up, left);
        t.mark([i - 1, j, 'compare'], [i, j - 1, 'compare'], [i, j, 'new']);
        t.set(i, j, best, 'default', up >= left ? '↑' : '←');
      }
      memo[i][j] = best;
      t.snap(`Store memo[${i}][${j}] = ${best} and return it to the caller.`, 5, {
        i,
        j,
        [`memo[${i}][${j}]`]: best,
        calls: count,
      });
      calls.exit(String(best));
      return best;
    };
    const length = lcs(n, m);

    // every cell on the way back was needed by the recursion, so it is filled
    const out: string[] = [];
    let i = n;
    let j = m;
    while (i > 0 && j > 0) {
      const match = a[i - 1] === b[j - 1];
      t.base[i][j] = match ? 'found' : 'path';
      if (match) {
        out.unshift(a[i - 1]);
        i--;
        j--;
      } else if ((memo[i - 1][j] ?? 0) >= (memo[i][j - 1] ?? 0)) i--;
      else j--;
    }
    const solved = memo.flat().filter((v) => v !== undefined).length;
    t.answer = `LCS("${a}", "${b}") = "${out.join('')}" (length ${length})`;
    return t.done(
      `Longest common subsequence: "${out.join('')}" of length ${length}. ${count} calls, ${hits} answered by the memo; only ${solved} of the ${n * m} table cells were needed.`,
      5,
      { length, calls: count, 'memo hits': hits },
    );
  }
}
