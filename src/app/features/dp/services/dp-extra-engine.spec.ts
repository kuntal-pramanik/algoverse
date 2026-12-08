import { TestBed } from '@angular/core/testing';
import { DP_DEFAULT_INPUT, DP_LPS_STRING } from '../../../data/mocks/dp';
import { EXTRA_DP_ALGORITHMS } from '../models/dp';
import { DpEngine } from './dp-engine';
import { DpExtraEngine, EXTRA_INFO } from './dp-extra-engine';

// ── brute-force references ─────────────────────────────────────────
const mcm = (p: number[], i: number, j: number): number => {
  if (i === j) return 0;
  let best = Infinity;
  for (let k = i; k < j; k++)
    best = Math.min(best, mcm(p, i, k) + mcm(p, k + 1, j) + p[i - 1] * p[k] * p[j]);
  return best;
};
const rod = (price: number[], n: number): number => {
  let best = 0;
  for (let first = 1; first <= n; first++)
    best = Math.max(best, price[first - 1] + rod(price, n - first));
  return best;
};
const subsetExists = (xs: number[], t: number): boolean => {
  for (let mask = 0; mask < 1 << xs.length; mask++) {
    let s = 0;
    for (let i = 0; i < xs.length; i++) if (mask & (1 << i)) s += xs[i];
    if (s === t) return true;
  }
  return false;
};
const minPath = (g: number[][], r: number, c: number): number => {
  if (r === 0 && c === 0) return g[0][0];
  const up = r > 0 ? minPath(g, r - 1, c) : Infinity;
  const left = c > 0 ? minPath(g, r, c - 1) : Infinity;
  return g[r][c] + Math.min(up, left);
};
const isPal = (s: string) => s === [...s].reverse().join('');
const lpsBrute = (s: string): number => {
  let best = 0;
  for (let mask = 1; mask < 1 << s.length; mask++) {
    const sub = [...s].filter((_, i) => mask & (1 << i)).join('');
    if (isPal(sub)) best = Math.max(best, sub.length);
  }
  return best;
};
const isSubsequence = (sub: string, s: string): boolean => {
  let i = 0;
  for (const ch of s) if (ch === sub[i]) i++;
  return i === sub.length;
};
const canBreak = (s: string, dict: string[]): boolean =>
  s === '' || dict.some((w) => s.startsWith(w) && canBreak(s.slice(w.length), dict));

describe('DpExtraEngine', () => {
  let engine: DpExtraEngine;
  beforeEach(() => (engine = TestBed.inject(DpExtraEngine)));
  const last = <T>(frames: T[]) => frames.at(-1)!;

  it('matrix chain matches brute force and prints a full parenthesisation', () => {
    for (const p of [
      [10, 30, 5, 60],
      [10, 30, 5, 60, 10],
      [40, 20, 30, 10, 30],
      [5, 4, 6, 2, 7, 3],
    ]) {
      const f = last(engine.matrixChain(p));
      expect(f.vars?.['cost']).toBe(mcm(p, 1, p.length - 1));
      const order = String(f.vars?.['order']);
      for (let i = 1; i < p.length; i++) expect(order).toContain(`A${i}`);
    }
  });

  it('rod cutting matches brute force and the pieces add up', () => {
    for (const price of [
      [1, 5, 8, 9, 10, 17, 17, 20],
      [3, 5, 8, 9, 10, 17, 17, 20],
      [2, 2, 2],
    ]) {
      const f = last(engine.rodCutting(price));
      const best = rod(price, price.length);
      expect(f.vars?.['revenue']).toBe(best);
      const pieces = /into ([\d +]+) →/
        .exec(f.state.answer!)![1]
        .split('+')
        .map((x) => Number(x.trim()));
      expect(pieces.reduce((a, b) => a + b, 0)).toBe(price.length);
      expect(pieces.reduce((a, b) => a + price[b - 1], 0)).toBe(best);
    }
  });

  it('subset sum agrees with brute force and the subset is real', () => {
    for (const [xs, t] of [
      [[3, 34, 4, 12, 5, 2], 9],
      [[3, 34, 4, 12, 5, 2], 30],
      [[2, 4, 6], 5],
      [[7], 7],
    ] as [number[], number][]) {
      const f = last(engine.subsetSum(xs, t, false));
      expect(f.vars?.['possible']).toBe(subsetExists(xs, t));
      if (f.vars?.['possible']) {
        const picked = String(f.vars['subset']).split(',').map(Number);
        expect(picked.reduce((a, b) => a + b, 0)).toBe(t);
      }
    }
  });

  it('partition mode handles odd totals and even splits', () => {
    expect(last(engine.subsetSum([1, 5, 11, 5], 0, true)).vars?.['possible']).toBe(true);
    expect(last(engine.subsetSum([1, 2, 5], 0, true)).vars?.['possible']).toBe(false); // total 8 is even but no subset makes 4
    expect(last(engine.subsetSum([1, 2, 4], 0, true)).state.answer).toContain('odd');
  });

  it('min path sum matches brute force and marks a monotone path', () => {
    for (const g of [
      [
        [1, 3, 1],
        [1, 5, 1],
        [4, 2, 1],
      ],
      DP_DEFAULT_INPUT.grid.map((r) => [...r]),
      [[5, 9, 2]],
    ]) {
      const f = last(engine.minPathSum(g));
      expect(f.vars?.['minimum']).toBe(minPath(g, g.length - 1, g[0].length - 1));
      const cells = f.state.table
        .flatMap((row, r) => row.map((c, k) => (c.state === 'path' ? [r, k] : null)))
        .filter(Boolean);
      expect(cells.length).toBe(g.length + g[0].length - 1);
    }
  });

  it('LPS length matches brute force and the palindrome is a subsequence', () => {
    for (const s of [DP_LPS_STRING.a, 'AGBDBA', 'ABCD', 'RACECAR', 'A']) {
      const f = last(engine.lps(s));
      const pal = String(f.vars?.['palindrome']);
      expect(f.vars?.['length']).toBe(lpsBrute(s));
      expect(pal.length).toBe(lpsBrute(s));
      expect(isPal(pal)).toBe(true);
      expect(isSubsequence(pal, s)).toBe(true);
    }
  });

  it('word break agrees with recursion and the split rebuilds the text', () => {
    for (const [s, dict] of [
      ['applepenapple', ['apple', 'pen']],
      ['catsandog', ['cats', 'dog', 'sand', 'and', 'cat']],
      ['catsanddog', ['cats', 'dog', 'sand', 'and', 'cat']],
      ['aaaab', ['a', 'aa']],
    ] as [string, string[]][]) {
      const f = last(engine.wordBreak(s, dict));
      expect(f.vars?.['possible']).toBe(canBreak(s, dict));
      if (f.vars?.['possible']) {
        const parts = String(f.vars['split']).split(' ');
        expect(parts.join('')).toBe(s);
        expect(parts.every((w) => dict.includes(w))).toBe(true);
      }
    }
  });

  for (const id of EXTRA_DP_ALGORITHMS) {
    it(`${id}: frames via DpEngine have notes, valid lines, intro and answer`, () => {
      const frames = TestBed.inject(DpEngine).generate(id, {
        ...DP_DEFAULT_INPUT,
        ...(id === 'lps' ? DP_LPS_STRING : {}),
      });
      const lines = EXTRA_INFO[id].pseudocode.length;
      expect(frames.length).toBeGreaterThan(3);
      expect(frames[0].line).toBe(-1);
      for (const f of frames) {
        expect(f.note.length).toBeGreaterThan(0);
        expect(f.line ?? 0).toBeLessThan(lines);
      }
      expect(frames.at(-1)!.state.answer).toBeTruthy();
    });
  }
});
