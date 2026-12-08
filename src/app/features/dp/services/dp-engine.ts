import { Injectable, inject } from '@angular/core';
import { AlgorithmInfo, Frame } from '../../../shared/player/frame';
import { CoreDpAlgorithmId, DpAlgorithmId, DpInput, DpState } from '../models/dp';
import { DpExtraEngine, EXTRA_INFO, isExtra } from './dp-extra-engine';
import { GridTracer, INF, clamp, clean, fmt, grid, range } from './grid-tracer';

const INFO: Record<CoreDpAlgorithmId, AlgorithmInfo> = {
  fibonacci: {
    id: 'fibonacci',
    name: 'Fibonacci (tabulation)',
    pseudocode: [
      'dp[0] ← 0; dp[1] ← 1',
      'for i ← 2 to n',
      '  dp[i] ← dp[i − 1] + dp[i − 2]',
      'return dp[n]',
    ],
  },
  lcs: {
    id: 'lcs',
    name: 'Longest Common Subsequence',
    pseudocode: [
      'dp[i][0] ← 0; dp[0][j] ← 0',
      'for i ← 1 to n',
      '  for j ← 1 to m',
      '    if a[i − 1] = b[j − 1]',
      '      dp[i][j] ← dp[i − 1][j − 1] + 1',
      '    else dp[i][j] ← max(dp[i − 1][j], dp[i][j − 1])',
      'backtrack from dp[n][m] to read the LCS',
    ],
  },
  knapsack: {
    id: 'knapsack',
    name: '0/1 Knapsack',
    pseudocode: [
      'dp[0][w] ← 0 for every w',
      'for i ← 1 to n',
      '  for w ← 0 to W',
      '    dp[i][w] ← dp[i − 1][w]            ▸ skip item i',
      '    if wᵢ ≤ w',
      '      dp[i][w] ← max(dp[i][w], dp[i − 1][w − wᵢ] + vᵢ)',
      'backtrack: item i taken ⇔ dp[i][w] ≠ dp[i − 1][w]',
    ],
  },
  'edit-distance': {
    id: 'edit-distance',
    name: 'Edit Distance (Levenshtein)',
    pseudocode: [
      'dp[i][0] ← i; dp[0][j] ← j',
      'for i ← 1 to n',
      '  for j ← 1 to m',
      '    if a[i − 1] = b[j − 1]: dp[i][j] ← dp[i − 1][j − 1]',
      '    else dp[i][j] ← 1 + min(delete ↑, insert ←, replace ↖)',
      'backtrack from dp[n][m] to list the operations',
    ],
  },
  'coin-change': {
    id: 'coin-change',
    name: 'Coin Change (min coins)',
    pseudocode: [
      'dp[0] ← 0; dp[1..A] ← ∞',
      'for a ← 1 to A',
      '  for c in coins',
      '    if c ≤ a and dp[a − c] + 1 < dp[a]',
      '      dp[a] ← dp[a − c] + 1; last[a] ← c',
      'follow last[] back from A to list the coins',
    ],
  },
  lis: {
    id: 'lis',
    name: 'Longest Increasing Subsequence',
    pseudocode: [
      'dp[i] ← 1 for every i',
      'for i ← 1 to n − 1',
      '  for j ← 0 to i − 1',
      '    if a[j] < a[i] and dp[j] + 1 > dp[i]',
      '      dp[i] ← dp[j] + 1; prev[i] ← j',
      'end ← argmax(dp); follow prev[] to rebuild',
    ],
  },
};

/** Pure frame generators for the dynamic-programming visualizer. */
@Injectable({ providedIn: 'root' })
export class DpEngine {
  private readonly extra = inject(DpExtraEngine);

  info(id: DpAlgorithmId): AlgorithmInfo {
    return isExtra(id) ? EXTRA_INFO[id] : INFO[id];
  }

  generate(id: DpAlgorithmId, input: DpInput): Frame<DpState>[] {
    if (isExtra(id)) return this.extra.generate(id, input);
    switch (id) {
      case 'fibonacci':
        return this.fibonacci(clamp(input.n, 2, 25));
      case 'lcs':
        return this.lcs(clean(input.a), clean(input.b));
      case 'knapsack':
        return this.knapsack(input.weights, input.values, clamp(input.capacity, 1, 15));
      case 'edit-distance':
        return this.editDistance(clean(input.a), clean(input.b));
      case 'coin-change':
        return this.coinChange(input.coins, clamp(input.amount, 1, 25));
      case 'lis':
        return this.lis(input.seq.slice(0, 14));
    }
  }

  // ── Fibonacci ───────────────────────────────────────────────────
  fibonacci(n: number): Frame<DpState>[] {
    const t = new GridTracer(1, n + 1, ['F'], range(0, n).map(String));
    const dp = new Array<number>(n + 1).fill(0);
    dp[1] = 1;
    t.set(0, 0, 0, 'visited');
    t.set(0, 1, 1, 'visited');
    t.mark([0, 0, 'active'], [0, 1, 'active']);
    t.mark();
    t.snap(
      `Goal: F(${n}). Each Fibonacci number is the sum of the two before it. Plain recursion recomputes the same values again and again, so we store each F(i) in a table cell dp[i] and fill it left → right.`,
      0,
      { n },
    );
    t.mark([0, 0, 'active'], [0, 1, 'active']);
    t.snap('Base cases: F(0) = 0 and F(1) = 1 – these are known without any work.', 0, { n });
    for (let i = 2; i <= n; i++) {
      dp[i] = dp[i - 1] + dp[i - 2];
      t.mark([0, i - 1, 'compare'], [0, i - 2, 'compare'], [0, i, 'active']);
      t.snap(
        `To get F(${i}) we only need the two cells already filled: F(${i - 1}) and F(${i - 2}).`,
        1,
        { i },
      );
      t.set(0, i, dp[i]);
      t.snap(`F(${i}) = F(${i - 1}) + F(${i - 2}) = ${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}.`, 2, {
        i,
        [`dp[${i}]`]: `${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}`,
      });
    }
    t.base[0][n] = 'path';
    t.answer = `F(${n}) = ${dp[n]} – computed with ${n - 1} additions instead of ~${Math.round(1.618 ** n)} recursive calls.`;
    return t.done(`Done: F(${n}) = ${dp[n]}.`, 3, { n, result: dp[n] });
  }

  // ── LCS ─────────────────────────────────────────────────────────
  lcs(a: string, b: string): Frame<DpState>[] {
    const n = a.length;
    const m = b.length;
    const t = new GridTracer(n + 1, m + 1, ['∅', ...a], ['∅', ...b]);
    const dp = grid(n + 1, m + 1, 0);
    for (let i = 0; i <= n; i++) t.set(i, 0, 0, 'visited');
    for (let j = 0; j <= m; j++) t.set(0, j, 0, 'visited');
    t.snap(
      `dp[i][j] = length of the longest common subsequence of the first i letters of "${a}" and the first j letters of "${b}". A subsequence keeps letter order but may skip letters.`,
      0,
      { n, m },
    );
    t.snap('Row 0 and column 0 are 0: if one string is empty, nothing can be in common.', 0, {
      n,
      m,
    });
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const key = `dp[${i}][${j}]`;
        if (a[i - 1] === b[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
          t.mark([i, j, 'active'], [i - 1, j - 1, 'compare']);
          t.set(i, j, dp[i][j], 'default', '↖');
          t.snap(
            `'${a[i - 1]}' = '${b[j - 1]}' – the letters match, so they extend the best answer without both letters (diagonal ${dp[i - 1][j - 1]}) by 1 → ${dp[i][j]}.`,
            4,
            {
              i,
              j,
              [key]: `dp[${i - 1}][${j - 1}] + 1 = ${dp[i - 1][j - 1]} + 1 = ${dp[i][j]}`,
            },
          );
        } else {
          const up = dp[i - 1][j];
          const left = dp[i][j - 1];
          dp[i][j] = Math.max(up, left);
          t.mark([i, j, 'active'], [i - 1, j, 'compare'], [i, j - 1, 'compare']);
          t.set(i, j, dp[i][j], 'default', up >= left ? '↑' : '←');
          t.snap(
            `'${a[i - 1]}' ≠ '${b[j - 1]}' – they can't both be used, so drop one letter: best of up (${up}, drop '${a[i - 1]}') and left (${left}, drop '${b[j - 1]}') = ${Math.max(up, left)}.`,
            5,
            {
              i,
              j,
              [key]: `max(${up}, ${left}) = ${dp[i][j]}`,
            },
          );
        }
        if (t.rec.truncated) break;
      }
    }
    // backtrack
    let i = n;
    let j = m;
    const out: string[] = [];
    while (i > 0 && j > 0) {
      t.base[i][j] = 'path';
      if (a[i - 1] === b[j - 1]) {
        out.unshift(a[i - 1]);
        t.base[i][j] = 'found';
        t.mark([i, j, 'active']);
        t.snap(`Match '${a[i - 1]}' belongs to the LCS → move diagonally.`, 6, {
          i,
          j,
          lcs: out.join(''),
        });
        i--;
        j--;
      } else {
        t.mark([i, j, 'active']);
        t.snap(
          `No match – follow the larger neighbour (${dp[i - 1][j] >= dp[i][j - 1] ? 'up' : 'left'}).`,
          6,
          {
            i,
            j,
            lcs: out.join(''),
          },
        );
        if (dp[i - 1][j] >= dp[i][j - 1]) i--;
        else j--;
      }
    }
    const lcs = out.join('');
    t.answer = `LCS("${a}", "${b}") = "${lcs}" (length ${dp[n][m]})`;
    return t.done(`Longest common subsequence: "${lcs}" of length ${dp[n][m]}.`, 6, {
      length: dp[n][m],
      lcs,
    });
  }

  // ── 0/1 knapsack ────────────────────────────────────────────────
  knapsack(weights: readonly number[], values: readonly number[], W: number): Frame<DpState>[] {
    const n = Math.min(weights.length, values.length, 7);
    const w = weights.slice(0, n).map((x) => clamp(x, 1, 15));
    const v = values.slice(0, n).map((x) => clamp(x, 0, 99));
    const rows = ['∅', ...range(1, n).map((i) => `#${i} (w${w[i - 1]}, v${v[i - 1]})`)];
    const t = new GridTracer(n + 1, W + 1, rows, range(0, W).map(String));
    const dp = grid(n + 1, W + 1, 0);
    for (let c = 0; c <= W; c++) t.set(0, c, 0, 'visited');
    t.snap(
      `dp[i][w] = the best total value using only the first i items with a bag that holds weight w. Each item is either taken whole or left (0/1). We will read the answer at dp[${n}][${W}].`,
      0,
      { n, W },
    );
    t.snap('Row 0: with no items to choose from, every capacity is worth 0.', 0, { n, W });
    for (let i = 1; i <= n; i++) {
      const wi = w[i - 1];
      const vi = v[i - 1];
      for (let c = 0; c <= W; c++) {
        const skip = dp[i - 1][c];
        const key = `dp[${i}][${c}]`;
        if (wi <= c) {
          const take = dp[i - 1][c - wi] + vi;
          dp[i][c] = Math.max(skip, take);
          t.mark([i, c, 'active'], [i - 1, c, 'compare'], [i - 1, c - wi, 'compare']);
          t.set(i, c, dp[i][c], 'default', take > skip ? '✓' : undefined);
          t.snap(
            `Item ${i} weighs ${wi} ≤ capacity ${c}, so we may take it: ${vi} (its value) + best for remaining capacity ${c - wi} (dp[${i - 1}][${c - wi}] = ${dp[i - 1][c - wi]}) = ${take}, vs skipping it = ${skip} → ${take > skip ? 'take is better' : skip > take ? 'skip is better' : 'both equal, keep skip'}.`,
            5,
            {
              i,
              w: c,
              [key]: `max(dp[${i - 1}][${c}]=${skip}, dp[${i - 1}][${c - wi}]+${vi}=${take}) = ${dp[i][c]}`,
            },
          );
        } else {
          dp[i][c] = skip;
          t.mark([i, c, 'active'], [i - 1, c, 'compare']);
          t.set(i, c, dp[i][c]);
          t.snap(
            `Item ${i} weighs ${wi} > capacity ${c}, so it cannot go in – the best stays what the first ${i - 1} items give: ${skip} (copied from the cell above).`,
            3,
            {
              i,
              w: c,
              [key]: `dp[${i - 1}][${c}] = ${skip}`,
            },
          );
        }
        if (t.rec.truncated) break;
      }
    }
    let c = W;
    const taken: number[] = [];
    for (let i = n; i >= 1; i--) {
      const took = dp[i][c] !== dp[i - 1][c];
      t.base[i][c] = took ? 'found' : 'path';
      t.mark([i, c, 'active']);
      t.snap(
        took
          ? `dp[${i}][${c}] ≠ dp[${i - 1}][${c}] → item ${i} is in the bag; capacity left ${c - w[i - 1]}.`
          : `dp[${i}][${c}] = dp[${i - 1}][${c}] → item ${i} is not taken.`,
        6,
        { i, w: c, taken: taken.length ? taken.join(', ') : '–' },
      );
      if (took) {
        taken.unshift(i);
        c -= w[i - 1];
      }
    }
    const weight = taken.reduce((s, i) => s + w[i - 1], 0);
    t.answer = `Best value ${dp[n][W]} using items {${taken.join(', ')}} (total weight ${weight}/${W})`;
    return t.done(`Optimal value ${dp[n][W]} with items {${taken.join(', ')}}.`, 6, {
      best: dp[n][W],
      weight,
    });
  }

  // ── Edit distance ───────────────────────────────────────────────
  editDistance(a: string, b: string): Frame<DpState>[] {
    const n = a.length;
    const m = b.length;
    const t = new GridTracer(n + 1, m + 1, ['∅', ...a], ['∅', ...b]);
    const dp = grid(n + 1, m + 1, 0);
    for (let i = 0; i <= n; i++) {
      dp[i][0] = i;
      t.set(i, 0, i, 'visited');
    }
    for (let j = 0; j <= m; j++) {
      dp[0][j] = j;
      t.set(0, j, j, 'visited');
    }
    t.snap(
      `dp[i][j] = the fewest single-letter edits (insert, delete, replace) that turn the first i letters of "${a}" into the first j letters of "${b}".`,
      0,
      { n, m },
    );
    t.snap(
      'Border: turning i letters into an empty word needs i deletions; building j letters from nothing needs j insertions.',
      0,
      { n, m },
    );
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const key = `dp[${i}][${j}]`;
        if (a[i - 1] === b[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1];
          t.mark([i, j, 'active'], [i - 1, j - 1, 'compare']);
          t.set(i, j, dp[i][j], 'default', '↖');
          t.snap(
            `'${a[i - 1]}' = '${b[j - 1]}' – same letter, no edit needed: cost equals the diagonal ${dp[i][j]}.`,
            3,
            { i, j, [key]: `${dp[i][j]}` },
          );
        } else {
          const del = dp[i - 1][j];
          const ins = dp[i][j - 1];
          const rep = dp[i - 1][j - 1];
          const best = Math.min(del, ins, rep);
          dp[i][j] = 1 + best;
          t.mark(
            [i, j, 'active'],
            [i - 1, j, 'compare'],
            [i, j - 1, 'compare'],
            [i - 1, j - 1, 'compare'],
          );
          t.set(i, j, dp[i][j], 'default', best === rep ? '↖' : best === del ? '↑' : '←');
          t.snap(
            `'${a[i - 1]}' ≠ '${b[j - 1]}' – one edit is needed. Cheapest of: delete '${a[i - 1]}' (↑ ${del}), insert '${b[j - 1]}' (← ${ins}), replace (↖ ${rep}) → 1 + ${best} = ${dp[i][j]}.`,
            4,
            {
              i,
              j,
              [key]: `1 + min(${del}, ${ins}, ${rep}) = ${dp[i][j]}`,
            },
          );
        }
        if (t.rec.truncated) break;
      }
    }
    let i = n;
    let j = m;
    const ops: string[] = [];
    while (i > 0 || j > 0) {
      t.base[i][j] = 'path';
      t.mark([i, j, 'active']);
      let op: string;
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
        op = `keep '${a[i - 1]}'`;
        i--;
        j--;
      } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
        op = `replace '${a[i - 1]}' → '${b[j - 1]}'`;
        i--;
        j--;
      } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
        op = `delete '${a[i - 1]}'`;
        i--;
      } else {
        op = `insert '${b[j - 1]}'`;
        j--;
      }
      ops.unshift(op);
      t.snap(`Backtrack: ${op}.`, 5, { op });
    }
    t.base[0][0] = 'path';
    const edits = ops.filter((o) => !o.startsWith('keep'));
    t.answer = `distance ${dp[n][m]}: ${edits.join(', ') || 'strings are equal'}`;
    return t.done(`Edit distance("${a}", "${b}") = ${dp[n][m]}.`, 5, { distance: dp[n][m] });
  }

  // ── Coin change ─────────────────────────────────────────────────
  coinChange(coinsIn: readonly number[], A: number): Frame<DpState>[] {
    const coins = [...new Set(coinsIn.map((c) => clamp(c, 1, 50)))]
      .sort((x, y) => x - y)
      .slice(0, 6);
    const t = new GridTracer(2, A + 1, ['dp', 'last'], range(0, A).map(String));
    const dp = new Array<number>(A + 1).fill(Infinity);
    const last = new Array<number>(A + 1).fill(0);
    dp[0] = 0;
    t.set(0, 0, 0, 'visited');
    for (let a = 1; a <= A; a++) t.set(0, a, INF, 'muted');
    t.snap(
      `dp[a] = the fewest coins that add up to exactly a, using coins {${coins.join(', ')}} as many times as we like. We build it from small amounts up to ${A}.`,
      0,
      { A },
    );
    t.snap(
      'dp[0] = 0 (no coins needed for 0). Every other amount starts at ∞ meaning "not reachable yet".',
      0,
      { A },
    );
    for (let a = 1; a <= A; a++) {
      for (const c of coins) {
        if (c > a) {
          t.mark([0, a, 'active']);
          t.snap(`Coin ${c} is larger than amount ${a} – skip.`, 3, { a, c });
          continue;
        }
        const cand = dp[a - c] + 1;
        const better = cand < dp[a];
        t.mark([0, a, 'active'], [0, a - c, 'compare']);
        t.snap(
          `Try coin ${c}: dp[${a - c}] + 1 = ${fmt(dp[a - c])} + 1 = ${fmt(cand)} ${better ? `< ${fmt(dp[a])} → improve` : `≥ ${fmt(dp[a])}`}.`,
          3,
          { a, c, [`dp[${a}]`]: `min(${fmt(dp[a])}, dp[${a - c}]+1 = ${fmt(cand)})` },
        );
        if (better) {
          dp[a] = cand;
          last[a] = c;
          t.set(0, a, cand, 'default');
          t.set(1, a, c, 'default');
          t.snap(`dp[${a}] = ${cand}, using coin ${c} last.`, 4, { a, c, [`dp[${a}]`]: cand });
        }
        if (t.rec.truncated) break;
      }
    }
    if (!Number.isFinite(dp[A])) {
      t.answer = `Amount ${A} cannot be made from {${coins.join(', ')}}`;
      return t.done(`No combination of coins makes ${A}.`, 5, { result: INF });
    }
    const used: number[] = [];
    for (let a = A; a > 0; a -= last[a]) {
      t.base[0][a] = 'path';
      t.base[1][a] = 'found';
      used.push(last[a]);
      t.mark([0, a, 'active']);
      t.snap(`last[${a}] = ${last[a]} → take coin ${last[a]}, ${a - last[a]} left.`, 5, {
        a,
        coins: used.join(' + '),
      });
    }
    t.base[0][0] = 'path';
    t.answer = `${A} = ${used.join(' + ')} → ${dp[A]} coins`;
    return t.done(`Minimum ${dp[A]} coins: ${used.join(' + ')}.`, 5, { result: dp[A] });
  }

  // ── LIS ─────────────────────────────────────────────────────────
  lis(seqIn: readonly number[]): Frame<DpState>[] {
    const a = seqIn.length ? [...seqIn] : [1];
    const n = a.length;
    const t = new GridTracer(3, n, ['a', 'dp', 'prev'], range(0, n - 1).map(String));
    const dp = new Array<number>(n).fill(1);
    const prev = new Array<number>(n).fill(-1);
    a.forEach((x, i) => {
      t.set(0, i, x, 'visited');
      t.set(1, i, 1);
      t.set(2, i, '–');
    });
    t.snap(
      'dp[i] = length of the longest increasing subsequence that ENDS at a[i]. prev[i] remembers which element came before it so we can rebuild the sequence.',
      0,
      { n },
    );
    t.snap('Start: every element alone is an increasing subsequence of length 1.', 0, { n });
    for (let i = 1; i < n; i++) {
      for (let j = 0; j < i; j++) {
        const ok = a[j] < a[i] && dp[j] + 1 > dp[i];
        t.mark([0, i, 'active'], [1, i, 'active'], [0, j, 'compare'], [1, j, 'compare']);
        t.snap(
          `${a[j]} ${a[j] < a[i] ? '<' : '≥'} ${a[i]}${a[j] < a[i] ? ` and dp[${j}] + 1 = ${dp[j] + 1} ${ok ? `> ${dp[i]} → extend` : `≤ ${dp[i]}`}` : ' → cannot extend'}.`,
          3,
          { i, j, [`dp[${i}]`]: dp[i], [`dp[${j}]`]: dp[j] },
        );
        if (ok) {
          dp[i] = dp[j] + 1;
          prev[i] = j;
          t.set(1, i, dp[i]);
          t.set(2, i, j);
          t.snap(`dp[${i}] = dp[${j}] + 1 = ${dp[i]}, prev[${i}] = ${j}.`, 4, {
            i,
            j,
            [`dp[${i}]`]: dp[i],
          });
        }
        if (t.rec.truncated) break;
      }
    }
    let end = 0;
    for (let i = 1; i < n; i++) if (dp[i] > dp[end]) end = i;
    const chain: number[] = [];
    for (let k = end; k !== -1; k = prev[k]) {
      chain.unshift(a[k]);
      t.base[0][k] = 'path';
      t.base[1][k] = 'path';
      t.mark([0, k, 'active']);
      t.snap(
        `Take a[${k}] = ${a[k]}${prev[k] !== -1 ? `, then jump to prev[${k}] = ${prev[k]}` : ' – start of the chain'}.`,
        5,
        {
          k,
          lis: chain.join(' < '),
        },
      );
    }
    t.answer = `LIS length ${dp[end]}: ${chain.join(' < ')}`;
    return t.done(`Longest increasing subsequence has length ${dp[end]}: ${chain.join(', ')}.`, 5, {
      length: dp[end],
    });
  }
}
