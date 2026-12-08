import { Injectable } from '@angular/core';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CoinInput, CoinStack, CoinState } from '../models/greedy';

export const COIN_CODE: readonly string[] = [
  'sort coins in descending order',
  'remaining ← amount',
  'for each coin c (largest first)',
  '  k ← ⌊remaining / c⌋',
  '  take k coins of c; remaining ← remaining − k × c',
  'if remaining > 0: greedy could not make change',
  'compare with the optimal answer (dynamic programming)',
];

export interface Optimal {
  readonly count: number;
  readonly pile: CoinStack[];
}

/** Greedy coin change compared with the DP optimum. */
@Injectable({ providedIn: 'root' })
export class CoinEngine {
  initial(input: CoinInput): CoinState {
    return {
      coins: desc(input.coins).map((c) => ({ id: `c${c}`, value: c })),
      pointers: [],
      pile: [],
      amount: input.amount,
      remaining: input.amount,
      greedyCount: 0,
    };
  }

  /** Minimum number of coins (unbounded) or null when impossible. */
  optimal(input: CoinInput): Optimal | null {
    const { amount } = input;
    const best = new Array<number>(amount + 1).fill(Infinity);
    const via = new Array<number>(amount + 1).fill(0);
    best[0] = 0;
    for (let a = 1; a <= amount; a++) {
      for (const c of input.coins) {
        if (c <= a && best[a - c] + 1 < best[a]) {
          best[a] = best[a - c] + 1;
          via[a] = c;
        }
      }
    }
    if (!Number.isFinite(best[amount])) return null;
    const counts = new Map<number, number>();
    for (let a = amount; a > 0; a -= via[a]) counts.set(via[a], (counts.get(via[a]) ?? 0) + 1);
    return {
      count: best[amount],
      pile: desc([...counts.keys()]).map((coin) => ({ coin, count: counts.get(coin)! })),
    };
  }

  /** Greedy result: coin count and leftover (0 = success). */
  greedy(input: CoinInput): { count: number; remaining: number } {
    let remaining = input.amount;
    let count = 0;
    for (const c of desc(input.coins)) {
      count += Math.floor(remaining / c);
      remaining %= c;
    }
    return { count, remaining };
  }

  generate(input: CoinInput): Frame<CoinState>[] {
    const rec = new FrameRecorder<CoinState>();
    const coins = desc(input.coins);
    const pile: CoinStack[] = [];
    let remaining = input.amount;
    let count = 0;
    // eslint-disable-next-line prefer-const -- read by snap() before it is assigned at the end
    let optimal: Optimal | null | undefined;

    const snap = (
      note: string,
      line: number,
      vars: Record<string, VarValue> = {},
      active?: { i: number; state: VisualState },
      done: ReadonlySet<number> = new Set(),
    ) =>
      rec.add({
        state: {
          coins: coins.map((c, i) => ({
            id: `c${c}`,
            value: c,
            state: active?.i === i ? active.state : done.has(i) ? 'muted' : undefined,
          })),
          pointers: active ? [{ index: active.i, label: 'c', tone: active.state }] : [],
          pile: pile.map((p) => ({ ...p })),
          amount: input.amount,
          remaining,
          greedyCount: count,
          optimal,
        },
        note,
        line,
        vars: { ...vars, remaining, coins: count },
      });

    snap(
      `Goal: pay ${input.amount} using as few coins as possible. Greedy idea: always grab the biggest coin that still fits. It feels obviously right – let's see if it really is for these coins.`,
      0,
      { amount: input.amount },
    );
    snap(
      `Coins sorted from largest to smallest: ${coins.join(', ')}. Still to pay: ${input.amount}.`,
      1,
    );

    const done = new Set<number>();
    for (const [i, c] of coins.entries()) {
      if (remaining === 0) break;
      const k = Math.floor(remaining / c);
      snap(
        `How many ${c}s fit into ${remaining}? ⌊${remaining} / ${c}⌋ = ${k}.`,
        3,
        { c, k: `⌊${remaining} / ${c}⌋ = ${k}` },
        { i, state: k > 0 ? 'active' : 'compare' },
        done,
      );
      if (k > 0) {
        const before = remaining;
        remaining -= k * c;
        count += k;
        pile.push({ coin: c, count: k });
        snap(
          `Take ${k} × ${c}. Remaining = ${before} − ${k} × ${c} = ${remaining}.`,
          4,
          { c, k },
          { i, state: 'found' },
          done,
        );
      } else {
        snap(
          `${c} is bigger than ${remaining}, so skip it.`,
          4,
          { c },
          { i, state: 'muted' },
          done,
        );
      }
      done.add(i);
    }

    if (remaining > 0) {
      snap(
        `Stuck! ${remaining} is left but no coin is small enough. Greedy failed to make change even though it took only big coins.`,
        5,
        {},
        undefined,
        done,
      );
    }

    optimal = this.optimal(input);
    const opt = optimal;
    let verdict: string;
    if (!opt)
      verdict = `No combination of these coins makes ${input.amount}, so nobody can do better.`;
    else if (remaining > 0)
      verdict = `But the best answer uses ${opt.count} coins: ${describe(opt.pile)}. Greedy missed it – a big early pick can paint you into a corner.`;
    else if (opt.count < count)
      verdict = `Greedy used ${count} coins, yet the optimum is ${opt.count}: ${describe(opt.pile)}. For this coin system greedy is NOT optimal – dynamic programming is needed.`;
    else
      verdict = `Greedy used ${count} coins and that is optimal (${opt.count}). Coin systems like this are called "canonical".`;
    snap(`Check against dynamic programming (tries every amount from 0 up). ${verdict}`, 6, {
      greedy: remaining > 0 ? 'failed' : count,
      optimal: opt ? opt.count : 'impossible',
    });
    return rec.frames();
  }
}

const desc = (coins: readonly number[]): number[] => [...new Set(coins)].sort((a, b) => b - a);
const describe = (pile: readonly CoinStack[]): string =>
  pile.map((p) => `${p.count} × ${p.coin}`).join(' + ');
