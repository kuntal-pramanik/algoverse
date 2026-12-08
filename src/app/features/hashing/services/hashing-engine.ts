import { Injectable } from '@angular/core';
import { Frame, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  HashMode,
  HashModel,
  HashOp,
  HashSlotView,
  HashState,
  OpenSlot,
  TOMBSTONE,
} from '../models/hashing';

type Vars = Record<string, VarValue>;

export interface HashResult {
  readonly frames: Frame<HashState>[];
  readonly model: HashModel;
  readonly found?: boolean;
}

/** Above this load factor the table grows (open addressing degrades fast). */
export const MAX_LOAD: Record<HashMode, number> = {
  chaining: 1,
  linear: 0.7,
  quadratic: 0.7,
  double: 0.7,
};
export const MAX_KEYS = 40;

const CODE = {
  chaining: {
    insert: [
      'b ← h(k) = k mod m',
      'for each x in bucket[b]: if x = k → already present',
      'append k to bucket[b]',
      'n ← n + 1; if n / m > α_max: rehash into ≈ 2m buckets',
    ],
    search: [
      'b ← h(k) = k mod m',
      'for each x in bucket[b]',
      '  if x = k: return found',
      'return not found',
    ],
    delete: ['b ← h(k) = k mod m', 'find k in bucket[b]', 'unlink it from the chain; n ← n − 1'],
  },
  open: {
    insert: [
      'h ← k mod m; i ← 0',
      'j ← probe(h, i) mod m   ▸ linear h+i · quadratic h+i² · double h+i·h₂',
      'if slot[j] is empty (or deleted): slot[j] ← k; done',
      'if slot[j] = k: already present',
      'i ← i + 1; go to line 2      ▸ collision',
      'n ← n + 1; if n / m > α_max: rehash into ≈ 2m slots',
    ],
    search: [
      'h ← k mod m; i ← 0',
      'j ← probe(h, i) mod m',
      'if slot[j] is empty: not found – stop',
      'if slot[j] = k: found',
      'i ← i + 1; go to line 2      ▸ skip occupied & deleted',
    ],
    delete: [
      'find k using the same probe sequence as search',
      'slot[j] ← DELETED (tombstone)   ▸ keeps later probe chains intact',
      'n ← n − 1',
    ],
  },
} as const;

export const isPrime = (n: number): boolean => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};
export const nextPrime = (n: number): number => {
  let p = Math.max(2, n);
  while (!isPrime(p)) p++;
  return p;
};
const prevPrime = (n: number): number => {
  let p = n - 1;
  while (p > 2 && !isPrime(p)) p--;
  return Math.max(2, p);
};

/** Mutable working copy used while recording an operation. */
interface Work {
  mode: HashMode;
  m: number;
  chains: number[][];
  slots: OpenSlot[];
  count: number;
  collisions: number;
}

/** Pure frame generators for the hash table visualizer. */
@Injectable({ providedIn: 'root' })
export class HashingEngine {
  pseudocode(mode: HashMode, op: HashOp): readonly string[] {
    return CODE[mode === 'chaining' ? 'chaining' : 'open'][op];
  }

  empty(mode: HashMode, m: number): HashModel {
    return {
      mode,
      m,
      chains: mode === 'chaining' ? Array.from({ length: m }, () => []) : [],
      slots: mode === 'chaining' ? [] : new Array<OpenSlot>(m).fill(null),
      count: 0,
      collisions: 0,
    };
  }

  /** Builds a table silently (no frames). Grows if needed. */
  build(mode: HashMode, m: number, keys: readonly number[]): HashModel {
    let model = this.empty(mode, m);
    for (const k of keys) model = this.insert(model, k).model;
    return { ...model, collisions: 0 };
  }

  keys(model: HashModel): number[] {
    return model.mode === 'chaining'
      ? model.chains.flat()
      : model.slots.filter((s): s is number => typeof s === 'number');
  }

  view(
    model: HashModel,
    slotMarks = new Map<number, VisualState>(),
    keyMarks = new Map<number, VisualState>(),
  ): HashState {
    const slots: HashSlotView[] = Array.from({ length: model.m }, (_, index) => {
      if (model.mode === 'chaining') {
        return {
          index,
          state: slotMarks.get(index) ?? 'default',
          entries: model.chains[index].map((key) => ({
            key,
            state: keyMarks.get(key) ?? 'default',
          })),
          tombstone: false,
        };
      }
      const s = model.slots[index];
      return {
        index,
        state:
          slotMarks.get(index) ??
          (typeof s === 'number' ? (keyMarks.get(s) ?? 'default') : 'default'),
        entries: typeof s === 'number' ? [{ key: s, state: keyMarks.get(s) ?? 'default' }] : [],
        tombstone: s === TOMBSTONE,
      };
    });
    return {
      mode: model.mode,
      m: model.m,
      slots,
      count: model.count,
      loadFactor: model.count / model.m,
      collisions: model.collisions,
    };
  }

  /** Index of the i-th probe plus a human formula. */
  probe(
    mode: HashMode,
    key: number,
    m: number,
    i: number,
  ): { j: number; formula: string; h2?: number } {
    const h = key % m;
    switch (mode) {
      case 'quadratic':
        return { j: (h + i * i) % m, formula: `(${h} + ${i}²) mod ${m} = ${(h + i * i) % m}` };
      case 'double': {
        const R = prevPrime(m);
        const h2 = R - (key % R);
        return {
          j: (h + i * h2) % m,
          formula: `(${h} + ${i}·${h2}) mod ${m} = ${(h + i * h2) % m}`,
          h2,
        };
      }
      default:
        return { j: (h + i) % m, formula: `(${h} + ${i}) mod ${m} = ${(h + i) % m}` };
    }
  }

  // ── insert ──────────────────────────────────────────────────────
  insert(model: HashModel, key: number): HashResult {
    const w = this.work(model);
    const frames: Frame<HashState>[] = [];
    const snap = (
      note: string,
      line: number,
      vars: Vars,
      slot?: [number, VisualState],
      keyMark?: [number, VisualState],
    ) => frames.push(this.frame(w, note, line, { k: key, m: w.m, ...vars }, slot, keyMark));
    const hk = `${key} mod ${w.m} = ${key % w.m}`;

    if (w.mode === 'chaining') {
      const b = key % w.m;
      snap(
        `Insert ${key}. The hash function turns the key into a bucket number: h(${key}) = ${hk}. So ${key} belongs in bucket ${b}.`,
        0,
        { 'h(k)': hk },
        [b, 'active'],
      );
      const chain = w.chains[b];
      if (chain.length) {
        w.collisions++;
        snap(
          `Bucket ${b} already holds ${chain.length} key${chain.length > 1 ? 's' : ''} – a collision. With chaining that's fine: keys share the bucket as a linked list. First make sure ${key} isn't already there.`,
          1,
          { 'h(k)': hk, collisions: w.collisions },
          [b, 'compare'],
        );
        for (const x of chain) {
          snap(
            `Compare ${x} with ${key}: ${x === key ? 'equal' : 'different'}.`,
            1,
            { 'h(k)': hk, x },
            [b, 'compare'],
            [x, x === key ? 'found' : 'compare'],
          );
          if (x === key) {
            snap(
              `${key} is already in the table – nothing to insert (sets keep each key once).`,
              1,
              {},
              [b, 'found'],
              [x, 'found'],
            );
            return { frames, model: this.freeze(w) };
          }
        }
      }
      chain.push(key);
      w.count++;
      snap(
        `Append ${key} to the end of bucket ${b}'s chain.`,
        2,
        { 'h(k)': hk, chain: chain.length },
        [b, 'active'],
        [key, 'new'],
      );
    } else {
      let firstTomb = -1;
      let placed = false;
      for (let i = 0; i < w.m; i++) {
        const { j, formula, h2 } = this.probe(w.mode, key, w.m, i);
        const vars: Vars = {
          'h(k)': hk,
          i,
          probe: formula,
          ...(h2 !== undefined ? { 'h₂(k)': h2 } : {}),
        };
        const s = w.slots[j];
        if (i === 0)
          snap(
            `Insert ${key}. Home slot: h(${key}) = ${hk}.${w.mode === 'double' ? ` Its step size is h₂(${key}) = ${h2}.` : ''} Open addressing stores one key per slot, so we look for a free one starting here.`,
            0,
            vars,
            [j, 'active'],
          );
        snap(
          `Probe ${i}: slot ${j} ${s === null ? 'is empty' : s === TOMBSTONE ? 'is a deleted slot (tombstone)' : `holds ${s}`}.`,
          1,
          vars,
          [j, 'compare'],
        );
        if (s === key) {
          snap(`${key} is already stored here – nothing to insert.`, 3, vars, [j, 'found']);
          return { frames, model: this.freeze(w) };
        }
        if (s === TOMBSTONE) {
          if (firstTomb < 0) firstTomb = j;
          snap(
            `Remember tombstone slot ${j} as a free spot, but keep probing in case ${key} already exists further on.`,
            4,
            vars,
            [j, 'compare'],
          );
          continue;
        }
        if (s === null) {
          const target = firstTomb >= 0 ? firstTomb : j;
          w.slots[target] = key;
          w.count++;
          snap(
            `Store ${key} in slot ${target}${target !== j ? ' (the first deleted slot we passed)' : ''}.`,
            2,
            vars,
            [target, 'new'],
          );
          placed = true;
          break;
        }
        w.collisions++;
        snap(
          `Collision: slot ${j} is taken by ${s}. ${this.stepHint(w.mode, i)}`,
          4,
          { ...vars, collisions: w.collisions },
          [j, 'swap'],
        );
      }
      if (!placed && firstTomb >= 0) {
        w.slots[firstTomb] = key;
        w.count++;
        placed = true;
        snap(`Store ${key} in the deleted slot ${firstTomb}.`, 2, {}, [firstTomb, 'new']);
      }
      if (!placed) {
        snap(
          `Every probe hit an occupied slot – the ${w.mode} probe sequence cannot reach a free slot. The table must grow.`,
          5,
          {},
        );
        this.rehash(w, frames, key);
        const again = this.insert(this.freeze(w), key);
        return { frames: [...frames, ...again.frames], model: again.model };
      }
    }

    const alpha = w.count / w.m;
    const max = MAX_LOAD[w.mode];
    const lastLine = w.mode === 'chaining' ? 3 : 5;
    snap(
      `Load factor α = n / m = ${w.count} / ${w.m} = ${alpha.toFixed(2)}${alpha > max ? ` > ${max} – too full, lookups would slow down.` : ` ≤ ${max}, still roomy.`}`,
      lastLine,
      { α: alpha.toFixed(2), α_max: max },
    );
    if (alpha > max) this.rehash(w, frames);
    return { frames, model: this.freeze(w) };
  }

  // ── search ──────────────────────────────────────────────────────
  search(model: HashModel, key: number): HashResult {
    const w = this.work(model);
    const frames: Frame<HashState>[] = [];
    const snap = (
      note: string,
      line: number,
      vars: Vars,
      slot?: [number, VisualState],
      keyMark?: [number, VisualState],
    ) => frames.push(this.frame(w, note, line, { k: key, m: w.m, ...vars }, slot, keyMark));
    const hk = `${key} mod ${w.m} = ${key % w.m}`;
    if (w.mode === 'chaining') {
      const b = key % w.m;
      snap(
        `Search ${key}: only bucket h(${key}) = ${hk} can contain it – no need to look anywhere else.`,
        0,
        { 'h(k)': hk },
        [b, 'active'],
      );
      let steps = 0;
      for (const x of w.chains[b]) {
        steps++;
        snap(
          `Compare ${x} with ${key}.`,
          1,
          { 'h(k)': hk, comparisons: steps },
          [b, 'compare'],
          [x, 'compare'],
        );
        if (x === key) {
          snap(
            `Found ${key} in bucket ${b} after ${steps} comparison${steps > 1 ? 's' : ''}.`,
            2,
            { comparisons: steps },
            [b, 'found'],
            [x, 'found'],
          );
          return { frames, model, found: true };
        }
      }
      snap(
        `Reached the end of bucket ${b}'s chain – ${key} is not in the table.`,
        3,
        { comparisons: steps },
        [b, 'removed'],
      );
      return { frames, model, found: false };
    }
    for (let i = 0; i < w.m; i++) {
      const { j, formula } = this.probe(w.mode, key, w.m, i);
      const s = w.slots[j];
      const vars: Vars = { 'h(k)': hk, i, probe: formula };
      if (i === 0)
        snap(
          `Search ${key}: start at its home slot h(${key}) = ${hk} and follow the same probe sequence an insert would.`,
          0,
          vars,
          [j, 'active'],
        );
      snap(
        `Probe ${i}: slot ${j} ${s === null ? 'is empty' : s === TOMBSTONE ? 'is a tombstone' : `holds ${s}`}.`,
        1,
        vars,
        [j, 'compare'],
      );
      if (s === null) {
        snap(
          `An empty slot ends the search: if ${key} existed, insert would have put it here or earlier. Not found.`,
          2,
          vars,
          [j, 'removed'],
        );
        return { frames, model, found: false };
      }
      if (s === key) {
        snap(`Found ${key} at slot ${j} after ${i + 1} probe${i ? 's' : ''}.`, 3, vars, [
          j,
          'found',
        ]);
        return { frames, model, found: true };
      }
      snap(
        s === TOMBSTONE
          ? `A tombstone means "something was deleted here" – keep going, ${key} may lie further along.`
          : `${s} ≠ ${key}, keep probing.`,
        4,
        vars,
        [j, 'muted'],
      );
    }
    snap(`Probed all ${w.m} slots without success – ${key} is not in the table.`, 2, {});
    return { frames, model, found: false };
  }

  // ── delete ──────────────────────────────────────────────────────
  remove(model: HashModel, key: number): HashResult {
    const found = this.search(model, key);
    const frames = [...found.frames];
    if (!found.found) {
      frames.push({
        ...frames[frames.length - 1],
        note: `Nothing to delete – ${key} is not stored.`,
        line: model.mode === 'chaining' ? 1 : 0,
      });
      return { frames, model, found: false };
    }
    const w = this.work(model);
    if (w.mode === 'chaining') {
      const b = key % w.m;
      frames.push(
        this.frame(
          w,
          `Unlink ${key} from bucket ${b}'s chain.`,
          2,
          { k: key },
          [b, 'active'],
          [key, 'removed'],
        ),
      );
      w.chains[b] = w.chains[b].filter((x) => x !== key);
      w.count--;
      frames.push(
        this.frame(
          w,
          `${key} removed. n = ${w.count}, α = ${(w.count / w.m).toFixed(2)}.`,
          2,
          { k: key },
          [b, 'default'],
        ),
      );
    } else {
      const j = w.slots.indexOf(key);
      frames.push(this.frame(w, `Delete ${key} from slot ${j}.`, 0, { k: key, j }, [j, 'removed']));
      w.slots[j] = TOMBSTONE;
      w.count--;
      frames.push(
        this.frame(
          w,
          `Mark slot ${j} as DELETED instead of empty. If we emptied it, a search for a key that was pushed past slot ${j} by collisions would stop here too early.`,
          1,
          { k: key, j, α: (w.count / w.m).toFixed(2) },
          [j, 'muted'],
        ),
      );
    }
    return { frames, model: this.freeze(w), found: true };
  }

  // ── helpers ─────────────────────────────────────────────────────
  private stepHint(mode: HashMode, i: number): string {
    switch (mode) {
      case 'linear':
        return 'Linear probing tries the very next slot (+1).';
      case 'quadratic':
        return `Quadratic probing jumps further each time: +${(i + 1) ** 2} from home, which breaks up clusters.`;
      case 'double':
        return 'Double hashing steps by h₂(k), a second hash, so different keys follow different paths.';
      default:
        return '';
    }
  }

  private rehash(w: Work, frames: Frame<HashState>[], pending?: number): void {
    const keys =
      w.mode === 'chaining'
        ? w.chains.flat()
        : w.slots.filter((s): s is number => typeof s === 'number');
    const oldM = w.m;
    const newM = nextPrime(oldM * 2);
    const line = w.mode === 'chaining' ? 3 : 5;
    frames.push(
      this.frame(
        w,
        `Rehash: grow from ${oldM} to ${newM} ${w.mode === 'chaining' ? 'buckets' : 'slots'} (next prime ≥ 2m). Every key must be re-hashed because k mod m changes when m changes.`,
        line,
        { 'old m': oldM, 'new m': newM },
      ),
    );
    w.m = newM;
    w.chains = w.mode === 'chaining' ? Array.from({ length: newM }, () => []) : [];
    w.slots = w.mode === 'chaining' ? [] : new Array<OpenSlot>(newM).fill(null);
    w.count = 0;
    for (const k of keys) {
      let at: number;
      if (w.mode === 'chaining') {
        at = k % newM;
        w.chains[at].push(k);
      } else {
        at = -1;
        for (let i = 0; i < newM; i++) {
          const { j } = this.probe(w.mode, k, newM, i);
          if (w.slots[j] === null) {
            at = j;
            break;
          }
        }
        if (at < 0) continue;
        w.slots[at] = k;
      }
      w.count++;
      frames.push(
        this.frame(
          w,
          `Re-insert ${k}: ${k} mod ${newM} = ${k % newM}${at !== k % newM ? ` → slot ${at}` : ''}.`,
          line,
          { k, m: newM },
          [at, 'new'],
        ),
      );
    }
    if (pending !== undefined)
      frames.push(
        this.frame(w, `Table grown to ${newM}. Now retry inserting ${pending}.`, 0, {
          k: pending,
          m: newM,
        }),
      );
  }

  private frame(
    w: Work,
    note: string,
    line: number,
    vars: Vars,
    slot?: [number, VisualState],
    keyMark?: [number, VisualState],
  ): Frame<HashState> {
    const slots = new Map<number, VisualState>(slot && slot[0] >= 0 ? [slot] : []);
    const keys = new Map<number, VisualState>(keyMark ? [keyMark] : []);
    return {
      state: this.view(this.freeze(w), slots, keys),
      note,
      line,
      vars: { ...vars, n: w.count, α: (w.count / w.m).toFixed(2), collisions: w.collisions },
    };
  }

  private work(model: HashModel): Work {
    return {
      mode: model.mode,
      m: model.m,
      chains: model.chains.map((c) => [...c]),
      slots: [...model.slots],
      count: model.count,
      collisions: model.collisions,
    };
  }

  private freeze(w: Work): HashModel {
    return { ...w, chains: w.chains.map((c) => [...c]), slots: [...w.slots] };
  }
}
