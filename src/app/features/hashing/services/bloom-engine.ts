import { Injectable } from '@angular/core';
import { FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { BloomModel, BloomState, Results } from '../models/cache';

export const BLOOM_CODE = {
  insert: [
    'insert(x):',
    '  h1 ← hashA(x); h2 ← hashB(x)',
    '  for i ← 0 to k − 1',
    '    g ← (h1 + i·h2) mod m          ▸ i-th hash function',
    '    bits[g] ← 1',
  ],
  query: [
    'mightContain(x):',
    '  h1 ← hashA(x); h2 ← hashB(x)',
    '  for i ← 0 to k − 1',
    '    g ← (h1 + i·h2) mod m',
    '    if bits[g] = 0: return "definitely not"',
    '  return "probably yes"   ▸ may be a false positive',
  ],
};

export const BLOOM_DEFAULTS = { m: 20, k: 3, items: ['cat', 'dog', 'owl', 'fox', 'bee'] };
/** Candidate words scanned when looking for a false positive. */
export const BLOOM_PROBES = [
  'ant',
  'bat',
  'cow',
  'elk',
  'emu',
  'gnu',
  'hen',
  'jay',
  'koi',
  'yak',
  'ape',
  'eel',
  'pig',
  'ram',
  'rat',
  'asp',
  'boa',
  'cod',
  'doe',
  'ewe',
  'gar',
  'kid',
  'mole',
  'moth',
  'newt',
  'orca',
  'puma',
  'seal',
  'swan',
  'toad',
  'wolf',
  'wren',
  'lion',
  'lynx',
  'mink',
  'bear',
  'crab',
  'crow',
  'deer',
  'dove',
  'duck',
  'frog',
  'goat',
  'hare',
  'ibis',
  'kiwi',
];
export const BLOOM_LIMITS = { mMin: 8, mMax: 48, kMin: 1, kMax: 5, items: 20, word: 12 };

type Vars = Record<string, VarValue>;
type Result = Results<BloomModel, BloomState>;

/** Polynomial rolling hash: h = (h·31 + code) mod 10007. */
export function hashA(x: string): number {
  let h = 0;
  for (const ch of x) h = (h * 31 + ch.charCodeAt(0)) % 10007;
  return h;
}

/** djb2-style second hash: h = (h·33 + code) mod 10009, never 0. */
export function hashB(x: string): number {
  let h = 5381 % 10009;
  for (const ch of x) h = (h * 33 + ch.charCodeAt(0)) % 10009;
  return h || 1;
}

/** The k bit positions of x (double hashing). */
export function positions(x: string, m: number, k: number): number[] {
  const h1 = hashA(x);
  const h2 = hashB(x);
  return Array.from({ length: k }, (_, i) => (h1 + i * h2) % m);
}

/** Estimated false-positive probability (1 − e^(−kn/m))^k. */
export function fpRate(m: number, k: number, n: number): number {
  return Math.pow(1 - Math.exp((-k * n) / m), k);
}

/** Bloom filter: a bit array plus k hash functions. */
@Injectable({ providedIn: 'root' })
export class BloomEngine {
  create(m: number, k: number, items: readonly string[] = []): BloomModel {
    const bits = new Array<number>(m).fill(0);
    for (const x of items) for (const g of positions(x, m, k)) bits[g] = 1;
    return { m, k, bits, items: [...items] };
  }

  view(
    model: BloomModel,
    marks: ReadonlyMap<number, VisualState> = new Map(),
    ptrs: CellPointer[] = [],
    word?: string,
    verdict?: BloomState['verdict'],
  ): BloomState {
    return {
      bits: model.bits.map((b, i) => ({
        id: i,
        value: b,
        caption: String(i),
        state: marks.get(i) ?? (b ? 'visited' : undefined),
      })),
      pointers: ptrs,
      items: model.items,
      word,
      verdict,
    };
  }

  insert(model: BloomModel, x: string): Result {
    const { m, k } = model;
    const bits = [...model.bits];
    const rec = new FrameRecorder<BloomState>();
    const marks = new Map<number, VisualState>();
    const h1 = hashA(x);
    const h2 = hashB(x);
    const cur = (): BloomModel => ({ ...model, bits: [...bits] });
    const snap = (
      note: string,
      line: number,
      vars: Vars,
      ptrs: CellPointer[] = [],
      verdict?: BloomState['verdict'],
    ) => rec.add({ state: this.view(cur(), new Map(marks), ptrs, x, verdict), note, line, vars });
    snap(
      `Goal: add "${x}". A Bloom filter never stores the word itself – it only switches on ${k} bit${k > 1 ? 's' : ''} chosen by hash functions. Later, if any of those bits is 0, the word was never added.`,
      0,
      { x, m, k },
    );
    snap(
      `Hash "${x}" twice: h1 = ${h1}, h2 = ${h2}. The k hash functions are g_i = (h1 + i·h2) mod ${m} (double hashing).`,
      1,
      { h1, h2 },
    );
    for (let i = 0; i < k; i++) {
      const g = (h1 + i * h2) % m;
      const was = bits[g];
      bits[g] = 1;
      marks.set(g, was ? 'compare' : 'new');
      snap(
        `g${i} = (${h1} + ${i}·${h2}) mod ${m} = ${h1 + i * h2} mod ${m} = ${g} → set bit ${g}${was ? ' (already 1 – shared with another word)' : ''}.`,
        4,
        { i, g, [`bits[${g}]`]: 1 },
        [{ index: g, label: `g${i}` }],
      );
    }
    const next: BloomModel = { ...model, bits, items: [...model.items, x] };
    const set = bits.reduce((s, b) => s + b, 0);
    rec.add({
      state: this.view(next, new Map(marks), [], x, 'inserted'),
      note: `"${x}" added. ${set} of ${m} bits are now 1; with n = ${next.items.length} words the false-positive chance is about ${(fpRate(m, k, next.items.length) * 100).toFixed(1)}%.`,
      line: -1,
      vars: { n: next.items.length, 'bits set': set },
    });
    return { model: next, frames: rec.frames(), code: BLOOM_CODE.insert };
  }

  query(model: BloomModel, x: string): Result & { verdict: 'absent' | 'maybe' | 'false-positive' } {
    const { m, k } = model;
    const rec = new FrameRecorder<BloomState>();
    const marks = new Map<number, VisualState>();
    const h1 = hashA(x);
    const h2 = hashB(x);
    const snap = (
      note: string,
      line: number,
      vars: Vars,
      ptrs: CellPointer[] = [],
      verdict?: BloomState['verdict'],
    ) => rec.add({ state: this.view(model, new Map(marks), ptrs, x, verdict), note, line, vars });
    snap(
      `Goal: is "${x}" in the set? Check the same ${k} bit positions that inserting it would have set.`,
      0,
      { x, m, k },
    );
    snap(`h1 = ${h1}, h2 = ${h2}.`, 1, { h1, h2 });
    for (let i = 0; i < k; i++) {
      const g = (h1 + i * h2) % m;
      if (!model.bits[g]) {
        marks.set(g, 'removed');
        snap(
          `g${i} = (${h1} + ${i}·${h2}) mod ${m} = ${g}, and bit ${g} is 0. Inserting "${x}" would have set it, so "${x}" is DEFINITELY NOT in the set.`,
          4,
          { i, g, [`bits[${g}]`]: 0, answer: 'definitely not' },
          [{ index: g, label: `g${i}` }],
          'absent',
        );
        return { model, frames: rec.frames(), code: BLOOM_CODE.query, verdict: 'absent' };
      }
      marks.set(g, 'found');
      snap(
        `g${i} = (${h1} + ${i}·${h2}) mod ${m} = ${g} → bit ${g} is 1. Keep checking.`,
        3,
        { i, g, [`bits[${g}]`]: 1 },
        [{ index: g, label: `g${i}` }],
      );
    }
    const member = model.items.includes(x);
    const verdict = member ? 'maybe' : 'false-positive';
    snap(
      member
        ? `All ${k} bits are 1 → "probably yes". (It really was added.) A Bloom filter has no false negatives.`
        : `All ${k} bits are 1 → the filter says "probably yes" – but "${x}" was never added! Other words happened to set these bits: a FALSE POSITIVE. Expected rate ≈ ${(fpRate(m, k, model.items.length) * 100).toFixed(1)}%.`,
      5,
      { answer: 'probably yes', 'really added': member },
      [],
      verdict,
    );
    return { model, frames: rec.frames(), code: BLOOM_CODE.query, verdict };
  }

  /** First probe word that is not in the set but passes every bit check. */
  findFalsePositive(model: BloomModel): string | null {
    return (
      BLOOM_PROBES.find(
        (w) =>
          !model.items.includes(w) &&
          positions(w, model.m, model.k).every((g) => model.bits[g] === 1),
      ) ?? null
    );
  }
}
