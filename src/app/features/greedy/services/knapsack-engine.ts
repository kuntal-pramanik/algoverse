import { Injectable } from '@angular/core';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { KnapsackInput, KnapsackItem, KnapsackState } from '../models/greedy';

export const KNAPSACK_CODE: readonly string[] = [
  'for each item: ratio ← value / weight',
  'sort items by ratio (highest first)',
  'remaining ← W; total ← 0',
  'for each item in that order',
  '  if item.weight ≤ remaining',
  '    take all of it; remaining −= weight; total += value',
  '  else take fraction f = remaining / weight',
  '    total += f × value; remaining ← 0; stop',
  'return total',
];

/** Rounds for display: 12.5, 3.33, 60. */
export const fmt = (n: number): string => String(Math.round(n * 100) / 100);

/** Fractional knapsack by value density. */
@Injectable({ providedIn: 'root' })
export class KnapsackEngine {
  initial(input: KnapsackInput): KnapsackState {
    return {
      items: input.items.map((it) => ({ ...it, ratio: null, taken: 0, state: 'default' })),
      capacity: input.capacity,
      remaining: input.capacity,
      total: 0,
    };
  }

  /** Optimal fractional value (greedy). */
  solve(input: KnapsackInput): number {
    let rem = input.capacity;
    let total = 0;
    for (const it of byRatio(input.items)) {
      const take = Math.min(1, rem / it.weight);
      if (take <= 0) break;
      total += take * it.value;
      rem -= take * it.weight;
    }
    return total;
  }

  /** Best value when items cannot be split (brute force over ≤ 10 items). */
  zeroOne(input: KnapsackInput): number {
    const n = input.items.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask++) {
      let w = 0;
      let v = 0;
      input.items.forEach((it, i) => {
        if (mask & (1 << i)) {
          w += it.weight;
          v += it.value;
        }
      });
      if (w <= input.capacity + 1e-9) best = Math.max(best, v);
    }
    return best;
  }

  generate(input: KnapsackInput): Frame<KnapsackState>[] {
    const rec = new FrameRecorder<KnapsackState>();
    let order: KnapsackItem[] = [...input.items];
    const ratio = new Map<string, number>();
    const taken = new Map<string, number>();
    const states = new Map<string, VisualState>();
    let remaining = input.capacity;
    let total = 0;
    // eslint-disable-next-line prefer-const -- read by snap() before it is assigned at the end
    let zeroOne: number | undefined;

    const snap = (note: string, line: number, vars: Record<string, VarValue> = {}) =>
      rec.add({
        state: {
          items: order.map((it) => ({
            ...it,
            ratio: ratio.get(it.id) ?? null,
            taken: taken.get(it.id) ?? 0,
            state: states.get(it.id) ?? 'default',
          })),
          capacity: input.capacity,
          remaining,
          total,
          zeroOne,
        },
        note,
        line,
        vars: { ...vars, W: input.capacity, remaining: fmt(remaining), total: fmt(total) },
      });

    snap(
      `Goal: carry the most value in a bag that holds ${input.capacity} kg. Items can be cut (like gold dust), so the greedy idea is to fill the bag with whatever is worth the most per kilogram first.`,
      0,
    );

    for (const it of input.items) {
      const r = it.value / it.weight;
      ratio.set(it.id, r);
      states.set(it.id, 'active');
      snap(`Value per kg of ${it.id}: ${it.value} / ${it.weight} = ${fmt(r)}.`, 0, {
        item: it.id,
        ratio: `${it.value} / ${it.weight} = ${fmt(r)}`,
      });
      states.delete(it.id);
    }

    order = byRatio(input.items);
    snap(
      `Sort by value per kg (best first): ${order.map((it) => `${it.id}(${fmt(ratio.get(it.id)!)})`).join(' → ')}.`,
      1,
    );
    snap(`Start with an empty bag: remaining = ${input.capacity}, total = 0.`, 2);

    for (const it of order) {
      if (remaining <= 1e-9) {
        states.set(it.id, 'muted');
        continue;
      }
      states.set(it.id, 'compare');
      const fits = it.weight <= remaining + 1e-9;
      snap(
        `Next best is ${it.id} (${it.weight} kg, value ${it.value}). Does it fit whole? ${it.weight} ≤ ${fmt(remaining)} → ${fits ? 'yes' : 'no'}.`,
        4,
        { item: it.id, test: `${it.weight} ≤ ${fmt(remaining)} → ${fits}` },
      );
      if (fits) {
        const before = remaining;
        remaining -= it.weight;
        total += it.value;
        taken.set(it.id, 1);
        states.set(it.id, 'found');
        snap(
          `Take all of ${it.id}: remaining = ${fmt(before)} − ${it.weight} = ${fmt(remaining)}, total += ${it.value} → ${fmt(total)}.`,
          5,
          { item: it.id },
        );
      } else {
        const f = remaining / it.weight;
        const gain = f * it.value;
        const before = remaining;
        total += gain;
        remaining = 0;
        taken.set(it.id, f);
        states.set(it.id, 'path');
        snap(
          `${it.id} is too heavy, so cut it: take ${fmt(before)} / ${it.weight} = ${fmt(f)} of it → value ${fmt(f)} × ${it.value} = ${fmt(gain)}. The bag is now exactly full.`,
          6,
          {
            item: it.id,
            fraction: `${fmt(before)} / ${it.weight} = ${fmt(f)}`,
            gain: `${fmt(f)} × ${it.value} = ${fmt(gain)}`,
          },
        );
      }
    }
    for (const it of order) if (!taken.has(it.id)) states.set(it.id, 'muted');

    zeroOne = this.zeroOne(input);
    const leftover = remaining > 1e-9 ? ` Everything fit with ${fmt(remaining)} kg to spare.` : '';
    snap(
      `Done – maximum value ${fmt(total)}.${leftover} Compare: if items could NOT be cut (0/1 knapsack) the best possible is ${fmt(zeroOne)}, and picking by ratio is no longer guaranteed to be optimal – that version needs dynamic programming.`,
      8,
      { '0/1 best': fmt(zeroOne) },
    );
    return rec.frames();
  }
}

const byRatio = (items: readonly KnapsackItem[]): KnapsackItem[] =>
  [...items].sort((a, b) => b.value / b.weight - a.value / a.weight || a.weight - b.weight);
