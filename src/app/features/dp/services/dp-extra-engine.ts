import { Injectable } from '@angular/core';
import { AlgorithmInfo, Frame } from '../../../shared/player/frame';
import {
  DpAlgorithmId,
  DpInput,
  DpState,
  EXTRA_DP_ALGORITHMS,
  ExtraDpAlgorithmId,
} from '../models/dp';
import { GridTracer, clamp, grid, range } from './grid-tracer';

export const isExtra = (id: DpAlgorithmId): id is ExtraDpAlgorithmId =>
  (EXTRA_DP_ALGORITHMS as readonly string[]).includes(id);

export const EXTRA_INFO: Record<ExtraDpAlgorithmId, AlgorithmInfo> = {
  'matrix-chain': {
    id: 'matrix-chain',
    name: 'Matrix Chain Multiplication',
    pseudocode: [
      'dp[i][i] ← 0 for every i',
      'for len ← 2 to n',
      '  for i ← 1 to n − len + 1;  j ← i + len − 1',
      '    for k ← i to j − 1',
      '      cost ← dp[i][k] + dp[k+1][j] + p[i−1]·p[k]·p[j]',
      '      keep the smallest cost; split[i][j] ← k',
      'follow split[][] to print the parentheses',
    ],
  },
  'rod-cutting': {
    id: 'rod-cutting',
    name: 'Rod Cutting',
    pseudocode: [
      'best[0] ← 0',
      'for len ← 1 to n',
      '  for first ← 1 to len',
      '    cand ← price[first] + best[len − first]',
      '    if cand > best[len]: best[len] ← cand; cut[len] ← first',
      'follow cut[] from n to list the pieces',
    ],
  },
  'subset-sum': {
    id: 'subset-sum',
    name: 'Subset Sum / Partition',
    pseudocode: [
      'dp[0][0] ← true; dp[0][s>0] ← false',
      'for i ← 1 to n',
      '  for s ← 0 to T',
      '    dp[i][s] ← dp[i − 1][s]                ▸ skip xᵢ',
      '    if xᵢ ≤ s and dp[i − 1][s − xᵢ]: dp[i][s] ← true  ▸ use xᵢ',
      'backtrack from dp[n][T] to recover the subset',
    ],
  },
  'min-path-sum': {
    id: 'min-path-sum',
    name: 'Minimum Path Sum',
    pseudocode: [
      'dp[0][0] ← cost[0][0]',
      'first row / column: only one way in → running sum',
      'for r ← 1 to R − 1',
      '  for c ← 1 to C − 1',
      '    dp[r][c] ← cost[r][c] + min(dp[r − 1][c] ↑, dp[r][c − 1] ←)',
      'walk back from the bottom-right corner to draw the path',
    ],
  },
  lps: {
    id: 'lps',
    name: 'Longest Palindromic Subsequence',
    pseudocode: [
      'dp[i][i] ← 1 for every i',
      'for len ← 2 to n',
      '  for i ← 0 to n − len;  j ← i + len − 1',
      '    if s[i] = s[j]: dp[i][j] ← dp[i + 1][j − 1] + 2',
      '    else dp[i][j] ← max(dp[i + 1][j], dp[i][j − 1])',
      'walk from dp[0][n − 1] to rebuild the palindrome',
    ],
  },
  'word-break': {
    id: 'word-break',
    name: 'Word Break',
    pseudocode: [
      'ok[0] ← true  ▸ the empty prefix',
      'for i ← 1 to n',
      '  for j ← 0 to i − 1',
      '    if ok[j] and s[j..i) is in the dictionary',
      '      ok[i] ← true; word[i] ← s[j..i); break',
      'if ok[n]: follow word[] back to split the text',
    ],
  },
};

/** Frame generators for the second batch of DP problems. */
@Injectable({ providedIn: 'root' })
export class DpExtraEngine {
  generate(id: ExtraDpAlgorithmId, input: DpInput): Frame<DpState>[] {
    switch (id) {
      case 'matrix-chain':
        return this.matrixChain(input.dims);
      case 'rod-cutting':
        return this.rodCutting(input.prices);
      case 'subset-sum':
        return this.subsetSum(input.set, input.target, input.partition);
      case 'min-path-sum':
        return this.minPathSum(input.grid);
      case 'lps':
        return this.lps(input.a);
      case 'word-break':
        return this.wordBreak(input.text, input.dict);
    }
  }

  // ── Matrix chain ────────────────────────────────────────────────
  matrixChain(dimsIn: readonly number[]): Frame<DpState>[] {
    const p = dimsIn.slice(0, 7).map((d) => clamp(d, 1, 99));
    const n = p.length - 1;
    const names = range(1, n).map((i) => `A${i}`);
    const t = new GridTracer(n, n, names, names);
    const dp = grid(n + 1, n + 1, 0);
    const split = grid(n + 1, n + 1, 0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) t.set(i, j, '', j < i ? 'muted' : 'default');
      t.set(i, i, 0, 'visited');
    }
    const shapes = names.map((nm, i) => `${nm} is ${p[i]}×${p[i + 1]}`).join(', ');
    t.snap(
      `Goal: multiply ${names.join('·')} with the fewest scalar multiplications. The order of multiplication changes the cost a lot, but not the result. dp[i][j] = cheapest cost to multiply A${'i'}…A${'j'}. Shapes: ${shapes}.`,
      -1,
      { n, dims: p.join(' × ') },
    );
    t.snap('A single matrix needs no multiplication, so the diagonal dp[i][i] is 0.', 0, { n });
    for (let len = 2; len <= n; len++) {
      t.mark();
      t.snap(
        `Chains of length ${len}: every answer only uses shorter chains that are already filled.`,
        1,
        { len },
      );
      for (let i = 1; i <= n - len + 1; i++) {
        const j = i + len - 1;
        dp[i][j] = Infinity;
        for (let k = i; k < j; k++) {
          const mult = p[i - 1] * p[k] * p[j];
          const cost = dp[i][k] + dp[k + 1][j] + mult;
          const better = cost < dp[i][j];
          t.mark([i - 1, j - 1, 'active'], [i - 1, k - 1, 'compare'], [k, j - 1, 'compare']);
          t.snap(
            `Split (A${i}…A${k})(A${k + 1}…A${j}) at k = ${k}: dp[${i}][${k}] + dp[${k + 1}][${j}] + ${p[i - 1]}·${p[k]}·${p[j]} = ${dp[i][k]} + ${dp[k + 1][j]} + ${mult} = ${cost}${better ? (Number.isFinite(dp[i][j]) ? ` – cheaper than ${dp[i][j]}, keep it` : ' – first option, keep it') : ` – not better than ${dp[i][j]}`}.`,
            4,
            { i, j, k, cost: `${dp[i][k]} + ${dp[k + 1][j]} + ${mult} = ${cost}` },
          );
          if (better) {
            dp[i][j] = cost;
            split[i][j] = k;
          }
          if (t.rec.truncated) break;
        }
        t.set(i - 1, j - 1, dp[i][j], 'default', `k${split[i][j]}`);
        t.mark([i - 1, j - 1, 'found']);
        t.snap(`dp[${i}][${j}] = ${dp[i][j]} (best split after A${split[i][j]}).`, 5, {
          i,
          j,
          [`dp[${i}][${j}]`]: dp[i][j],
        });
      }
    }
    const paren = (i: number, j: number): string => {
      t.base[i - 1][j - 1] = 'path';
      if (i === j) return `A${i}`;
      const k = split[i][j];
      return `(${paren(i, k)}·${paren(k + 1, j)})`;
    };
    const order = n === 1 ? 'A1' : paren(1, n);
    t.mark([0, n - 1, 'active']);
    t.snap(`Follow the stored split points from dp[1][${n}] to read the best order.`, 6, { order });
    t.answer = `Best order ${order} costs ${dp[1][n]} multiplications.`;
    return t.done(`Done: ${order} needs only ${dp[1][n]} scalar multiplications.`, 6, {
      cost: dp[1][n],
      order,
    });
  }

  // ── Rod cutting ─────────────────────────────────────────────────
  rodCutting(pricesIn: readonly number[]): Frame<DpState>[] {
    const price = pricesIn.slice(0, 12).map((x) => clamp(x, 0, 99));
    const n = price.length;
    const t = new GridTracer(2, n + 1, ['price', 'best'], range(0, n).map(String));
    const best = new Array<number>(n + 1).fill(0);
    const cut = new Array<number>(n + 1).fill(0);
    t.set(0, 0, '–', 'muted');
    for (let i = 1; i <= n; i++) t.set(0, i, price[i - 1], 'visited');
    t.set(1, 0, 0, 'visited');
    t.snap(
      `Goal: cut a rod of length ${n} into pieces and sell them for the most money. Row "price" says what a piece of each length sells for. best[len] = the most a rod of length len can earn.`,
      -1,
      { n },
    );
    t.snap('best[0] = 0: an empty rod earns nothing.', 0);
    for (let len = 1; len <= n; len++) {
      let top = -1;
      for (let first = 1; first <= len; first++) {
        const cand = price[first - 1] + best[len - first];
        const better = cand > top;
        t.mark([1, len, 'active'], [0, first, 'compare'], [1, len - first, 'compare']);
        t.snap(
          `Length ${len}: sell a first piece of length ${first} (${price[first - 1]}) + the best for the remaining ${len - first} (${best[len - first]}) = ${cand}${better ? (top < 0 ? '.' : ` > ${top}, new best.`) : ` ≤ ${top}, keep the old best.`}`,
          3,
          { len, first, cand: `${price[first - 1]} + ${best[len - first]} = ${cand}` },
        );
        if (better) {
          top = cand;
          cut[len] = first;
        }
        if (t.rec.truncated) break;
      }
      best[len] = top;
      t.set(1, len, top, 'default', `${cut[len]}`);
      t.mark([1, len, 'found']);
      t.snap(`best[${len}] = ${top}, first piece ${cut[len]}.`, 4, { len, [`best[${len}]`]: top });
    }
    const pieces: number[] = [];
    for (let len = n; len > 0; len -= cut[len]) {
      pieces.push(cut[len]);
      t.base[1][len] = 'path';
      t.mark([1, len, 'active']);
      t.snap(
        `From length ${len} the best first piece is ${cut[len]} → ${len - cut[len]} left.`,
        5,
        { pieces: pieces.join(' + ') },
      );
    }
    t.answer = `Cut into ${pieces.join(' + ')} → revenue ${best[n]} (selling it whole gives ${price[n - 1]}).`;
    return t.done(
      `Best revenue for length ${n} is ${best[n]} with pieces ${pieces.join(' + ')}.`,
      5,
      { revenue: best[n] },
    );
  }

  // ── Subset sum / partition ──────────────────────────────────────
  subsetSum(setIn: readonly number[], targetIn: number, partition: boolean): Frame<DpState>[] {
    const xs = setIn.slice(0, 8).map((x) => clamp(x, 1, 50));
    const total = xs.reduce((a, b) => a + b, 0);
    const n = xs.length;
    if (partition && total % 2 === 1) {
      const t = new GridTracer(
        1,
        n,
        ['x'],
        xs.map((_, i) => `#${i + 1}`),
      );
      xs.forEach((x, i) => t.set(0, i, x, 'visited'));
      t.snap(
        `Goal: split {${xs.join(', ')}} into two groups with equal sums. Each group would need total / 2.`,
        -1,
        { total },
      );
      t.answer = `Impossible – the total ${total} is odd, so it can't be split into two equal halves.`;
      return t.done(
        `The total ${total} is odd, so no equal partition exists – no table needed.`,
        -1,
        { total, possible: false },
      );
    }
    const T = clamp(partition ? total / 2 : targetIn, 0, 40);
    const rows = ['∅', ...xs.map((x, i) => `#${i + 1} (${x})`)];
    const t = new GridTracer(n + 1, T + 1, rows, range(0, T).map(String));
    const dp: boolean[][] = Array.from({ length: n + 1 }, () =>
      new Array<boolean>(T + 1).fill(false),
    );
    dp[0][0] = true;
    for (let s = 0; s <= T; s++) t.set(0, s, s === 0 ? 'T' : 'F', 'visited');
    t.snap(
      partition
        ? `Goal: split {${xs.join(', ')}} (total ${total}) into two equal halves. That's the same as finding a subset with sum ${total} / 2 = ${T}. dp[i][s] = "can the first i numbers make sum s?"`
        : `Goal: can some subset of {${xs.join(', ')}} add up to exactly ${T}? dp[i][s] = "can the first i numbers make sum s?" (T = yes, F = no).`,
      -1,
      { n, target: T },
    );
    t.snap('Row ∅: with no numbers, only sum 0 is possible (take nothing).', 0);
    for (let i = 1; i <= n; i++) {
      const x = xs[i - 1];
      for (let s = 0; s <= T; s++) {
        const skip = dp[i - 1][s];
        const use = x <= s && dp[i - 1][s - x];
        dp[i][s] = skip || use;
        const marks: [number, number, 'active' | 'compare'][] = [
          [i, s, 'active'],
          [i - 1, s, 'compare'],
        ];
        if (x <= s) marks.push([i - 1, s - x, 'compare']);
        t.mark(...marks);
        t.set(
          i,
          s,
          dp[i][s] ? 'T' : 'F',
          dp[i][s] ? 'sorted' : 'default',
          use && !skip ? '✓' : undefined,
        );
        t.snap(
          x > s
            ? `Sum ${s}: ${x} is too big to use, so copy the answer without it: ${skip ? 'T' : 'F'}.`
            : `Sum ${s}: skip ${x} → dp[${i - 1}][${s}] = ${skip ? 'T' : 'F'}; use ${x} → dp[${i - 1}][${s} − ${x}] = dp[${i - 1}][${s - x}] = ${dp[i - 1][s - x] ? 'T' : 'F'}. Either works → ${dp[i][s] ? 'T' : 'F'}.`,
          x > s ? 3 : 4,
          { i, s, x, [`dp[${i}][${s}]`]: dp[i][s] },
        );
        if (t.rec.truncated) break;
      }
    }
    if (!dp[n][T]) {
      t.mark([n, T, 'removed']);
      t.answer = partition
        ? `No equal partition: no subset reaches ${T}.`
        : `No subset of {${xs.join(', ')}} sums to ${T}.`;
      return t.done(`dp[${n}][${T}] = F → impossible.`, 5, { possible: false });
    }
    const chosen: number[] = [];
    let s = T;
    for (let i = n; i >= 1 && s >= 0; i--) {
      const used = !dp[i - 1][s];
      t.base[i][s] = used ? 'found' : 'path';
      t.mark([i, s, 'active']);
      t.snap(
        used
          ? `dp[${i - 1}][${s}] is F, so ${xs[i - 1]} must be used → remaining sum ${s - xs[i - 1]}.`
          : `dp[${i - 1}][${s}] is already T – reach ${s} without ${xs[i - 1]}.`,
        5,
        { i, s, chosen: chosen.length ? chosen.join(' + ') : '–' },
      );
      if (used) {
        chosen.unshift(xs[i - 1]);
        s -= xs[i - 1];
      }
    }
    const rest = [...xs];
    for (const c of chosen) rest.splice(rest.indexOf(c), 1);
    t.answer = partition
      ? `Equal halves: {${chosen.join(', ')}} and {${rest.join(', ')}} – both sum to ${T}.`
      : `Yes: ${chosen.join(' + ')} = ${T}.`;
    return t.done(`Found: ${chosen.join(' + ')} = ${T}.`, 5, {
      possible: true,
      subset: chosen.join(', '),
    });
  }

  // ── Minimum path sum ────────────────────────────────────────────
  minPathSum(gridIn: readonly (readonly number[])[]): Frame<DpState>[] {
    const cost = gridIn.slice(0, 6).map((r) => r.slice(0, 6).map((x) => clamp(x, 0, 99)));
    const R = cost.length;
    const C = cost[0]?.length ?? 0;
    const t = new GridTracer(
      R,
      C,
      range(0, R - 1).map((r) => `r${r}`),
      range(0, C - 1).map((c) => `c${c}`),
    );
    const dp = grid(R, C, 0);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) t.set(r, c, cost[r][c], 'muted');
    t.snap(
      `Goal: walk from the top-left to the bottom-right, moving only right or down, paying the number in every cell you enter. The faded numbers are the costs; we replace each with dp[r][c] = cheapest total to reach that cell.`,
      -1,
      { rows: R, cols: C },
    );
    dp[0][0] = cost[0][0];
    t.set(0, 0, dp[0][0], 'visited');
    t.mark([0, 0, 'active']);
    t.snap(`Start cell: you must pay its cost, so dp[0][0] = ${dp[0][0]}.`, 0);
    for (let c = 1; c < C; c++) {
      dp[0][c] = dp[0][c - 1] + cost[0][c];
      t.set(0, c, dp[0][c], 'visited', '←');
      t.mark([0, c, 'active'], [0, c - 1, 'compare']);
      t.snap(
        `Top row: the only way in is from the left → ${dp[0][c - 1]} + ${cost[0][c]} = ${dp[0][c]}.`,
        1,
        { r: 0, c },
      );
    }
    for (let r = 1; r < R; r++) {
      dp[r][0] = dp[r - 1][0] + cost[r][0];
      t.set(r, 0, dp[r][0], 'visited', '↑');
      t.mark([r, 0, 'active'], [r - 1, 0, 'compare']);
      t.snap(
        `Left column: the only way in is from above → ${dp[r - 1][0]} + ${cost[r][0]} = ${dp[r][0]}.`,
        1,
        { r, c: 0 },
      );
    }
    for (let r = 1; r < R; r++) {
      for (let c = 1; c < C; c++) {
        const up = dp[r - 1][c];
        const left = dp[r][c - 1];
        dp[r][c] = cost[r][c] + Math.min(up, left);
        t.set(r, c, dp[r][c], 'default', up <= left ? '↑' : '←');
        t.mark([r, c, 'active'], [r - 1, c, 'compare'], [r, c - 1, 'compare']);
        t.snap(
          `Cell (${r},${c}) costs ${cost[r][c]}. Arrive from above (${up}) or from the left (${left}) – take the cheaper ${Math.min(up, left)} → ${cost[r][c]} + ${Math.min(up, left)} = ${dp[r][c]}.`,
          4,
          { r, c, [`dp[${r}][${c}]`]: `${cost[r][c]} + min(${up}, ${left}) = ${dp[r][c]}` },
        );
        if (t.rec.truncated) break;
      }
    }
    let r = R - 1;
    let c = C - 1;
    const steps: string[] = [];
    while (true) {
      t.base[r][c] = 'path';
      steps.unshift(`(${r},${c})`);
      t.mark([r, c, 'active']);
      t.snap(`On the cheapest path: (${r},${c}) with running total ${dp[r][c]}.`, 5, { r, c });
      if (r === 0 && c === 0) break;
      if (r === 0) c--;
      else if (c === 0) r--;
      else if (dp[r - 1][c] <= dp[r][c - 1]) r--;
      else c--;
    }
    t.answer = `Minimum cost ${dp[R - 1][C - 1]} along ${steps.join(' → ')}.`;
    return t.done(`The cheapest route costs ${dp[R - 1][C - 1]}.`, 5, {
      minimum: dp[R - 1][C - 1],
    });
  }

  // ── Longest palindromic subsequence ─────────────────────────────
  lps(raw: string): Frame<DpState>[] {
    const s =
      raw
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 10) || 'A';
    const n = s.length;
    const letters = [...s].map((ch, i) => `${i}·${ch}`);
    const t = new GridTracer(n, n, letters, letters);
    const dp = grid(n, n, 0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) t.set(i, j, '', j < i ? 'muted' : 'default');
      dp[i][i] = 1;
      t.set(i, i, 1, 'visited');
    }
    t.snap(
      `Goal: the longest subsequence of "${s}" that reads the same backwards. dp[i][j] = longest palindromic subsequence inside s[i..j].`,
      -1,
      { s, n },
    );
    t.snap('Every single letter is a palindrome of length 1 – the diagonal.', 0);
    for (let len = 2; len <= n; len++) {
      for (let i = 0; i + len - 1 < n; i++) {
        const j = i + len - 1;
        if (s[i] === s[j]) {
          const inner = len === 2 ? 0 : dp[i + 1][j - 1];
          dp[i][j] = inner + 2;
          const marks: [number, number, 'active' | 'compare'][] = [[i, j, 'active']];
          if (len > 2) marks.push([i + 1, j - 1, 'compare']);
          t.mark(...marks);
          t.set(i, j, dp[i][j], 'default', '↙');
          t.snap(
            `s[${i}] = s[${j}] = '${s[i]}': both ends match, so wrap them around the best inside s[${i + 1}..${j - 1}] (${inner}) → ${inner} + 2 = ${dp[i][j]}.`,
            3,
            { i, j, [`dp[${i}][${j}]`]: `${inner} + 2 = ${dp[i][j]}` },
          );
        } else {
          const down = dp[i + 1][j];
          const left = dp[i][j - 1];
          dp[i][j] = Math.max(down, left);
          t.mark([i, j, 'active'], [i + 1, j, 'compare'], [i, j - 1, 'compare']);
          t.set(i, j, dp[i][j], 'default', down >= left ? '↓' : '←');
          t.snap(
            `'${s[i]}' ≠ '${s[j]}': they can't both be the ends, so drop one – best of s[${i + 1}..${j}] (${down}) and s[${i}..${j - 1}] (${left}) = ${dp[i][j]}.`,
            4,
            { i, j, [`dp[${i}][${j}]`]: `max(${down}, ${left}) = ${dp[i][j]}` },
          );
        }
        if (t.rec.truncated) break;
      }
    }
    // rebuild
    let i = 0;
    let j = n - 1;
    const front: string[] = [];
    const back: string[] = [];
    while (i <= j) {
      t.base[i][j] = 'path';
      t.mark([i, j, 'active']);
      if (i === j) {
        front.push(s[i]);
        t.snap(`Middle letter '${s[i]}'.`, 5, { i, j });
        break;
      }
      if (s[i] === s[j]) {
        front.push(s[i]);
        back.unshift(s[j]);
        t.snap(`Ends match '${s[i]}' – both belong to the palindrome.`, 5, {
          i,
          j,
          so_far: front.join('') + '…' + back.join(''),
        });
        i++;
        j--;
      } else if (dp[i + 1][j] >= dp[i][j - 1]) {
        t.snap(`Skip '${s[i]}' (the better answer is below).`, 5, { i, j });
        i++;
      } else {
        t.snap(`Skip '${s[j]}' (the better answer is to the left).`, 5, { i, j });
        j--;
      }
    }
    const pal = front.join('') + back.join('');
    t.answer = `Longest palindromic subsequence of "${s}" is "${pal}" (length ${dp[0][n - 1]}).`;
    return t.done(`Answer: "${pal}", length ${dp[0][n - 1]}.`, 5, {
      length: dp[0][n - 1],
      palindrome: pal,
    });
  }

  // ── Word break ──────────────────────────────────────────────────
  wordBreak(rawText: string, rawDict: readonly string[]): Frame<DpState>[] {
    const s =
      rawText
        .toLowerCase()
        .replace(/[^a-z]/g, '')
        .slice(0, 16) || 'a';
    const dict = new Set(
      rawDict.map((w) => w.toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean),
    );
    const n = s.length;
    const t = new GridTracer(3, n + 1, ['char', 'ok', 'word'], range(0, n).map(String));
    const ok = new Array<boolean>(n + 1).fill(false);
    const word = new Array<string>(n + 1).fill('');
    ok[0] = true;
    t.set(0, 0, '', 'muted');
    for (let i = 1; i <= n; i++) {
      t.set(0, i, s[i - 1], 'visited');
      t.set(1, i, '·');
    }
    t.set(1, 0, 'T', 'sorted');
    t.set(2, 0, '');
    t.snap(
      `Goal: can "${s}" be split into words from {${[...dict].join(', ')}}? ok[i] = "the first i letters can be split". Column i sits just after letter i.`,
      -1,
      { n, words: dict.size },
    );
    t.snap('ok[0] = T: the empty prefix needs no words.', 0);
    for (let i = 1; i <= n; i++) {
      for (let j = 0; j < i; j++) {
        if (!ok[j]) continue;
        const piece = s.slice(j, i);
        const hit = dict.has(piece);
        t.mark([1, i, 'active'], [1, j, 'compare']);
        t.snap(
          `Prefix of length ${j} is splittable; is the next piece "${piece}" (letters ${j + 1}–${i}) a word? ${hit ? 'Yes!' : 'No.'}`,
          3,
          { i, j, piece, inDict: hit },
        );
        if (hit) {
          ok[i] = true;
          word[i] = piece;
          break;
        }
        if (t.rec.truncated) break;
      }
      t.set(1, i, ok[i] ? 'T' : 'F', ok[i] ? 'sorted' : 'default');
      t.set(2, i, word[i]);
      t.mark([1, i, ok[i] ? 'found' : 'removed']);
      t.snap(
        ok[i]
          ? `ok[${i}] = T – "${s.slice(0, i)}" ends with the word "${word[i]}".`
          : `ok[${i}] = F – no word ends exactly here.`,
        4,
        { i, [`ok[${i}]`]: ok[i] },
      );
    }
    if (!ok[n]) {
      t.answer = `"${s}" cannot be split into dictionary words.`;
      return t.done(`ok[${n}] = F → no valid split.`, 5, { possible: false });
    }
    const parts: string[] = [];
    for (let i = n; i > 0; i -= word[i].length) {
      parts.unshift(word[i]);
      t.base[1][i] = 'path';
      t.base[2][i] = 'path';
      t.mark([2, i, 'active']);
      t.snap(`Last word "${word[i]}" → jump back to column ${i - word[i].length}.`, 5, {
        split: parts.join(' '),
      });
    }
    t.answer = `"${s}" = ${parts.map((p) => `"${p}"`).join(' + ')}`;
    return t.done(`Yes: ${parts.join(' · ')}.`, 5, { possible: true, split: parts.join(' ') });
  }
}
