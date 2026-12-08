import { Injectable } from '@angular/core';
import { AlgorithmInfo, Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { SearchAlgorithmId, SearchPreset, SearchState } from '../models/searching';

type Vars = Record<string, VarValue>;

const INFO: Record<SearchAlgorithmId, AlgorithmInfo> = {
  linear: {
    id: 'linear',
    name: 'Linear Search',
    pseudocode: [
      'for i ← 0 to n − 1',
      '  if a[i] = target',
      '    return i',
      'return −1  ▸ not found',
    ],
  },
  binary: {
    id: 'binary',
    name: 'Binary Search',
    pseudocode: [
      'lo ← 0; hi ← n − 1',
      'while lo ≤ hi',
      '  mid ← ⌊(lo + hi) / 2⌋',
      '  if a[mid] = target: return mid',
      '  else if a[mid] < target: lo ← mid + 1',
      '  else: hi ← mid − 1',
      'return −1  ▸ not found',
    ],
  },
  jump: {
    id: 'jump',
    name: 'Jump Search',
    pseudocode: [
      'step ← ⌊√n⌋; prev ← 0',
      'while a[min(step, n) − 1] < target',
      '  prev ← step; step ← step + ⌊√n⌋',
      '  if prev ≥ n: return −1',
      'for i ← prev to min(step, n) − 1',
      '  if a[i] = target: return i',
      'return −1  ▸ not found',
    ],
  },
  interpolation: {
    id: 'interpolation',
    name: 'Interpolation Search',
    pseudocode: [
      'lo ← 0; hi ← n − 1',
      'while lo ≤ hi and a[lo] ≤ target ≤ a[hi]',
      '  pos ← lo + ⌊(target − a[lo]) · (hi − lo) / (a[hi] − a[lo])⌋',
      '  if a[pos] = target: return pos',
      '  else if a[pos] < target: lo ← pos + 1',
      '  else: hi ← pos − 1',
      'return −1  ▸ not found',
    ],
  },
  exponential: {
    id: 'exponential',
    name: 'Exponential Search',
    pseudocode: [
      'if a[0] = target: return 0',
      'bound ← 1',
      'while bound < n and a[bound] ≤ target',
      '  bound ← bound × 2',
      'binarySearch(a, ⌊bound/2⌋, min(bound, n − 1))',
      '  mid ← ⌊(lo + hi) / 2⌋ … as binary search',
      'return −1  ▸ not found',
    ],
  },
  ternary: {
    id: 'ternary',
    name: 'Ternary Search',
    pseudocode: [
      'lo ← 0; hi ← n − 1',
      'while lo ≤ hi',
      '  m1 ← lo + ⌊(hi − lo)/3⌋; m2 ← hi − ⌊(hi − lo)/3⌋',
      '  if a[m1] = target: return m1; if a[m2] = target: return m2',
      '  if target < a[m1]: hi ← m1 − 1',
      '  else if target > a[m2]: lo ← m2 + 1',
      '  else: lo ← m1 + 1; hi ← m2 − 1',
      'return −1  ▸ not found',
    ],
  },
  fibonacci: {
    id: 'fibonacci',
    name: 'Fibonacci Search',
    pseudocode: [
      'fibM2 ← 0; fibM1 ← 1; fibM ← 1',
      'while fibM < n: fibM2 ← fibM1; fibM1 ← fibM; fibM ← fibM1 + fibM2',
      'offset ← −1',
      'while fibM > 1',
      '  i ← min(offset + fibM2, n − 1)',
      '  if a[i] < target: step down one Fibonacci number; offset ← i',
      '  else if a[i] > target: step down two Fibonacci numbers',
      '  else: return i',
      'if fibM1 = 1 and a[offset + 1] = target: return offset + 1',
      'return −1  ▸ not found',
    ],
  },
  bounds: {
    id: 'bounds',
    name: 'Lower & Upper Bound',
    pseudocode: [
      'lower = first index with a[i] ≥ x:',
      '  lo ← 0; hi ← n',
      '  while lo < hi: mid ← ⌊(lo + hi) / 2⌋',
      '    if a[mid] < x: lo ← mid + 1  else: hi ← mid',
      'upper = first index with a[i] > x: same loop, but',
      '    if a[mid] ≤ x: lo ← mid + 1  else: hi ← mid',
      'count ← upper − lower',
    ],
  },
};

const INTRO: Record<SearchAlgorithmId, string> = {
  linear:
    'Linear search simply checks each element from left to right – it does not need sorted data, but may look at every element.',
  binary:
    'Binary search uses the sorting: by checking the middle element it can throw away half of the remaining range at every step.',
  jump: 'Jump search skips ahead in blocks of √n elements until it passes the target, then scans back inside that one block.',
  interpolation:
    'Interpolation search guesses WHERE the target should be from its value (like opening a dictionary near "S" for "snake") instead of always using the middle.',
  exponential:
    'Exponential search doubles an index (1, 2, 4, 8…) to quickly find a range that must contain the target, then binary searches inside it.',
  ternary:
    'Ternary search checks two points that split the range into thirds and keeps only the third that can contain the target.',
  fibonacci:
    'Fibonacci search is like binary search, but it splits the range at Fibonacci-number distances (…, 5, 8, 13) – it only needs addition and subtraction, never division.',
  bounds:
    'Lower bound finds the FIRST position whose value is ≥ x; upper bound finds the first value > x. Their difference is how many times x occurs – two binary searches that work even with duplicates.',
};

class SearchTracer {
  readonly rec = new FrameRecorder<SearchState>();
  probes = 0;
  /** Indices already examined. */
  readonly checked = new Set<number>();
  lo = 0;
  hi: number;
  marks = new Map<number, VisualState>();
  pointers: CellPointer[] = [];
  result: number | null | undefined = undefined;
  bounds: { lower: number; upper: number } | undefined;

  constructor(
    readonly a: readonly number[],
    readonly target: number,
  ) {
    this.hi = a.length - 1;
  }

  snap(note: string, line: number, vars: Vars = {}): void {
    const cells = this.a.map((value, i) => {
      let state: VisualState = this.marks.get(i) ?? 'default';
      if (!this.marks.has(i)) {
        if (this.checked.has(i)) state = 'visited';
        if (i < this.lo || i > this.hi) state = 'muted';
      }
      return { id: i, value, state };
    });
    this.rec.add({
      state: {
        cells,
        pointers: [...this.pointers],
        result: this.result,
        probes: this.probes,
        bounds: this.bounds,
      },
      note,
      line,
      vars: { target: this.target, ...vars, probes: this.probes },
    });
  }

  /** Probe a[i]: count it, mark compare and return the value. */
  probe(i: number): number {
    this.probes++;
    this.checked.add(i);
    return this.a[i];
  }

  found(i: number, line: number, vars: Vars = {}): void {
    this.result = i;
    this.marks = new Map([[i, 'found']]);
    this.snap(
      `Found ${this.target} at index ${i}! It took ${this.probes} probe${this.probes === 1 ? '' : 's'} out of ${this.a.length} elements.`,
      line,
      {
        ...vars,
        result: i,
      },
    );
  }

  notFound(line: number, vars: Vars = {}): void {
    this.result = null;
    this.marks = new Map();
    this.pointers = [];
    this.snap(
      `The search range is empty, so ${this.target} is not in the array → return −1. Probes used: ${this.probes} of ${this.a.length}.`,
      line,
      { ...vars, result: -1 },
    );
  }
}

/** Pure frame generators for the searching algorithms. */
@Injectable({ providedIn: 'root' })
export class SearchingEngine {
  info(id: SearchAlgorithmId): AlgorithmInfo {
    return INFO[id];
  }

  /** Sorted deterministic dataset. */
  createInput(preset: SearchPreset, size: number, seed = 21, duplicates = false): number[] {
    const rand = seededRandom(seed);
    const n = Math.max(4, Math.min(32, size));
    if (duplicates) {
      // sorted runs of repeated values so lower and upper bound differ
      const out: number[] = [];
      let v = randomInt(rand, 2, 8);
      while (out.length < n) {
        const run = randomInt(rand, 1, 3);
        for (let k = 0; k < run && out.length < n; k++) out.push(v);
        v += randomInt(rand, 2, 9);
      }
      return out;
    }
    if (preset === 'uniform') {
      const start = randomInt(rand, 1, 9);
      const step = randomInt(rand, 3, 7);
      return Array.from({ length: n }, (_, i) => start + i * step);
    }
    if (preset === 'skewed') {
      return Array.from({ length: n }, (_, i) => Math.round(1 + Math.pow(i, 2.2) / 2) + i);
    }
    const set = new Set<number>();
    while (set.size < n) set.add(randomInt(rand, 1, 99));
    return [...set].sort((x, y) => x - y);
  }

  generate(id: SearchAlgorithmId, values: readonly number[], target: number): Frame<SearchState>[] {
    const t = new SearchTracer(values, target);
    t.snap(`Goal: find ${target} in ${values.length} sorted elements. ${INTRO[id]}`, 0, {
      n: values.length,
    });
    if (values.length) {
      switch (id) {
        case 'linear':
          this.linear(t);
          break;
        case 'binary':
          this.binary(t, 0, values.length - 1, 1);
          break;
        case 'jump':
          this.jump(t);
          break;
        case 'interpolation':
          this.interpolation(t);
          break;
        case 'exponential':
          this.exponential(t);
          break;
        case 'ternary':
          this.ternary(t);
          break;
        case 'fibonacci':
          this.fibonacci(t);
          break;
        case 'bounds':
          this.bounds(t);
          break;
      }
    } else {
      t.notFound(INFO[id].pseudocode.length - 1);
    }
    return t.rec.frames();
  }

  private linear(t: SearchTracer): void {
    for (let i = 0; i < t.a.length; i++) {
      const v = t.probe(i);
      t.marks = new Map([[i, 'compare']]);
      t.pointers = [{ index: i, label: 'i' }];
      t.snap(`a[${i}] = ${v} ${v === t.target ? '=' : '≠'} ${t.target}.`, 1, { i, 'a[i]': v });
      if (v === t.target) return t.found(i, 2, { i });
    }
    t.notFound(3);
  }

  /** Shared binary search body (also used by exponential search). */
  private binary(
    t: SearchTracer,
    lo: number,
    hi: number,
    loopLine: number,
    midLine = loopLine + 1,
  ): void {
    t.lo = lo;
    t.hi = hi;
    while (t.lo <= t.hi && !t.rec.truncated) {
      const { lo: l, hi: h } = t;
      const mid = Math.floor((l + h) / 2);
      const v = t.probe(mid);
      t.marks = new Map([[mid, 'compare']]);
      t.pointers = [
        { index: l, label: 'lo', tone: 'active' },
        { index: h, label: 'hi', tone: 'pivot' },
        { index: mid, label: 'mid', tone: 'compare', above: true },
      ];
      const calc = `⌊(${l} + ${h}) / 2⌋ = ${mid}`;
      t.snap(`mid = ${calc}; a[mid] = ${v}.`, midLine, { lo: l, hi: h, mid: calc, 'a[mid]': v });
      if (v === t.target) return t.found(mid, midLine + 1, { lo: l, hi: h, mid });
      if (v < t.target) {
        t.lo = mid + 1;
        t.marks = new Map();
        t.snap(
          `${v} < ${t.target}. The array is sorted, so everything at or left of mid is also too small → discard it: lo = ${mid} + 1 = ${mid + 1}.`,
          midLine + 2,
          {
            lo: t.lo,
            hi: h,
          },
        );
      } else {
        t.hi = mid - 1;
        t.marks = new Map();
        t.snap(
          `${v} > ${t.target}. Everything at or right of mid is even bigger → discard it: hi = ${mid} − 1 = ${mid - 1}.`,
          midLine + 3,
          {
            lo: l,
            hi: t.hi,
          },
        );
      }
    }
    t.notFound(INFO.binary.pseudocode.length - 1, { lo: t.lo, hi: t.hi });
  }

  private jump(t: SearchTracer): void {
    const n = t.a.length;
    const block = Math.max(1, Math.floor(Math.sqrt(n)));
    let step = block;
    let prev = 0;
    t.snap(`Block size = ⌊√${n}⌋ = ${block}.`, 0, { n, '√n': block, step, prev });
    while (true) {
      const end = Math.min(step, n) - 1;
      const v = t.probe(end);
      t.marks = new Map([[end, 'compare']]);
      t.pointers = [
        { index: prev, label: 'prev', tone: 'active' },
        { index: end, label: 'block end', tone: 'compare', above: true },
      ];
      t.snap(`Check block end a[${end}] = ${v} ${v < t.target ? '<' : '≥'} ${t.target}.`, 1, {
        prev,
        step,
        'a[end]': v,
      });
      if (v >= t.target) break;
      prev = step;
      step += block;
      t.lo = prev;
      t.snap(`Jump ahead: prev = ${prev}, step = ${prev} + ${block} = ${step}.`, 2, { prev, step });
      if (prev >= n) return t.notFound(3, { prev });
    }
    t.lo = prev;
    t.hi = Math.min(step, n) - 1;
    t.marks = new Map();
    t.snap(`Target must lie in block [${t.lo}..${t.hi}] – scan it linearly.`, 4, { prev, step });
    for (let i = t.lo; i <= t.hi; i++) {
      const v = t.probe(i);
      t.marks = new Map([[i, 'compare']]);
      t.pointers = [{ index: i, label: 'i', tone: 'compare' }];
      t.snap(`a[${i}] = ${v} ${v === t.target ? '=' : '≠'} ${t.target}.`, 5, { i, 'a[i]': v });
      if (v === t.target) return t.found(i, 5, { i });
      if (v > t.target) break;
    }
    t.notFound(6);
  }

  private interpolation(t: SearchTracer): void {
    const a = t.a;
    while (t.lo <= t.hi && t.target >= a[t.lo] && t.target <= a[t.hi] && !t.rec.truncated) {
      const { lo, hi } = t;
      const denom = a[hi] - a[lo];
      const pos = denom === 0 ? lo : lo + Math.floor(((t.target - a[lo]) * (hi - lo)) / denom);
      const formula =
        denom === 0
          ? `a[lo] = a[hi] → pos = ${lo}`
          : `${lo} + ⌊(${t.target} − ${a[lo]}) · (${hi} − ${lo}) / (${a[hi]} − ${a[lo]})⌋ = ${pos}`;
      const v = t.probe(pos);
      t.marks = new Map([[pos, 'compare']]);
      t.pointers = [
        { index: lo, label: 'lo', tone: 'active' },
        { index: hi, label: 'hi', tone: 'pivot' },
        { index: pos, label: 'pos', tone: 'compare', above: true },
      ];
      t.snap(`Estimate position: pos = ${formula}; a[pos] = ${v}.`, 2, {
        lo,
        hi,
        pos: formula,
        'a[pos]': v,
      });
      if (v === t.target) return t.found(pos, 3, { pos });
      t.marks = new Map();
      if (v < t.target) {
        t.lo = pos + 1;
        t.snap(`${v} < ${t.target} → lo = ${pos + 1}.`, 4, { lo: t.lo, hi });
      } else {
        t.hi = pos - 1;
        t.snap(`${v} > ${t.target} → hi = ${pos - 1}.`, 5, { lo, hi: t.hi });
      }
    }
    t.notFound(6, { lo: t.lo, hi: t.hi });
  }

  private exponential(t: SearchTracer): void {
    const n = t.a.length;
    const v0 = t.probe(0);
    t.marks = new Map([[0, 'compare']]);
    t.pointers = [{ index: 0, label: 'bound', tone: 'compare', above: true }];
    t.snap(`a[0] = ${v0} ${v0 === t.target ? '=' : '≠'} ${t.target}.`, 0, { 'a[0]': v0 });
    if (v0 === t.target) return t.found(0, 0);
    let bound = 1;
    while (bound < n) {
      const v = t.probe(bound);
      t.marks = new Map([[bound, 'compare']]);
      t.pointers = [{ index: bound, label: 'bound', tone: 'compare', above: true }];
      t.snap(`a[${bound}] = ${v} ${v <= t.target ? '≤' : '>'} ${t.target}.`, 2, {
        bound,
        'a[bound]': v,
      });
      if (v > t.target) break;
      if (v === t.target) return t.found(bound, 2, { bound });
      bound *= 2;
      t.marks = new Map();
      t.snap(`Double the bound → ${bound}.`, 3, { bound });
    }
    const lo = Math.floor(bound / 2);
    const hi = Math.min(bound, n - 1);
    t.marks = new Map();
    t.snap(
      `Range found: binary search in [${lo}..${hi}] (lo = ⌊${bound}/2⌋, hi = min(${bound}, ${n - 1})).`,
      4,
      {
        bound,
        lo,
        hi,
      },
    );
    this.binaryRange(t, lo, hi);
  }

  /** Binary search inside exponential search (pseudocode line 5). */
  private binaryRange(t: SearchTracer, lo: number, hi: number): void {
    t.lo = lo;
    t.hi = hi;
    while (t.lo <= t.hi && !t.rec.truncated) {
      const mid = Math.floor((t.lo + t.hi) / 2);
      const v = t.probe(mid);
      t.marks = new Map([[mid, 'compare']]);
      t.pointers = [
        { index: t.lo, label: 'lo', tone: 'active' },
        { index: t.hi, label: 'hi', tone: 'pivot' },
        { index: mid, label: 'mid', tone: 'compare', above: true },
      ];
      t.snap(`mid = ⌊(${t.lo} + ${t.hi}) / 2⌋ = ${mid}; a[mid] = ${v}.`, 5, {
        lo: t.lo,
        hi: t.hi,
        mid,
        'a[mid]': v,
      });
      if (v === t.target) return t.found(mid, 5, { mid });
      if (v < t.target) t.lo = mid + 1;
      else t.hi = mid - 1;
    }
    t.notFound(6);
  }

  private ternary(t: SearchTracer): void {
    while (t.lo <= t.hi && !t.rec.truncated) {
      const { lo, hi } = t;
      const third = Math.floor((hi - lo) / 3);
      const m1 = lo + third;
      const m2 = hi - third;
      const v1 = t.probe(m1);
      const v2 = t.probe(m2);
      t.marks = new Map([
        [m1, 'compare'],
        [m2, 'compare'],
      ]);
      t.pointers = [
        { index: lo, label: 'lo', tone: 'active' },
        { index: hi, label: 'hi', tone: 'pivot' },
        { index: m1, label: 'm1', tone: 'compare', above: true },
        { index: m2, label: 'm2', tone: 'compare', above: true },
      ];
      t.snap(
        `m1 = ${lo} + ⌊(${hi} − ${lo})/3⌋ = ${m1} (${v1}), m2 = ${hi} − ${third} = ${m2} (${v2}).`,
        2,
        {
          lo,
          hi,
          m1,
          m2,
          'a[m1]': v1,
          'a[m2]': v2,
        },
      );
      if (v1 === t.target) return t.found(m1, 3, { m1 });
      if (v2 === t.target) return t.found(m2, 3, { m2 });
      t.marks = new Map();
      if (t.target < v1) {
        t.hi = m1 - 1;
        t.snap(`${t.target} < ${v1} → keep the first third, hi = ${t.hi}.`, 4, { lo, hi: t.hi });
      } else if (t.target > v2) {
        t.lo = m2 + 1;
        t.snap(`${t.target} > ${v2} → keep the last third, lo = ${t.lo}.`, 5, { lo: t.lo, hi });
      } else {
        t.lo = m1 + 1;
        t.hi = m2 - 1;
        t.snap(`${v1} < ${t.target} < ${v2} → keep the middle third [${t.lo}..${t.hi}].`, 6, {
          lo: t.lo,
          hi: t.hi,
        });
      }
    }
    t.notFound(7);
  }

  private fibonacci(t: SearchTracer): void {
    const n = t.a.length;
    let fibM2 = 0;
    let fibM1 = 1;
    let fibM = 1;
    t.snap('Start with the three smallest Fibonacci numbers: fibM2 = 0, fibM1 = 1, fibM = 1.', 0, {
      fibM2,
      fibM1,
      fibM,
    });
    while (fibM < n) {
      fibM2 = fibM1;
      fibM1 = fibM;
      fibM = fibM1 + fibM2;
      t.snap(
        `fibM = ${fibM1} + ${fibM2} = ${fibM}${fibM < n ? ` < n = ${n}, keep growing` : ` ≥ n = ${n} → this Fibonacci number covers the whole array`}.`,
        1,
        { fibM2, fibM1, fibM },
      );
    }
    let offset = -1;
    t.snap('offset = −1 marks the end of the part already ruled out on the left.', 2, {
      offset,
      fibM2,
      fibM1,
      fibM,
    });
    while (fibM > 1 && !t.rec.truncated) {
      const i = Math.min(offset + fibM2, n - 1);
      const v = t.probe(i);
      t.marks = new Map([[i, 'compare']]);
      t.pointers = [
        ...(offset >= 0 ? [{ index: offset, label: 'offset', tone: 'muted' as const }] : []),
        { index: i, label: 'i', tone: 'compare', above: true },
      ];
      const calc = `min(${offset} + ${fibM2}, ${n - 1}) = ${i}`;
      t.snap(`i = ${calc}; a[i] = ${v}.`, 4, { offset, fibM2, fibM1, fibM, i: calc, 'a[i]': v });
      if (v === t.target) return t.found(i, 7, { i });
      t.marks = new Map();
      if (v < t.target) {
        const was = fibM;
        fibM = fibM1;
        fibM1 = fibM2;
        fibM2 = fibM - fibM1;
        offset = i;
        t.lo = i + 1;
        t.snap(
          `${v} < ${t.target} → everything up to index ${i} is too small. Move right: fibM ${was} → ${fibM}, fibM1 → ${fibM1}, fibM2 → ${fibM2}, offset = ${i}.`,
          5,
          { offset, fibM2, fibM1, fibM },
        );
      } else {
        const was = fibM;
        fibM = fibM2;
        fibM1 = fibM1 - fibM2;
        fibM2 = fibM - fibM1;
        t.hi = i - 1;
        t.snap(
          `${v} > ${t.target} → the target is left of index ${i}. Shrink by two Fibonacci steps: fibM ${was} → ${fibM}, fibM1 → ${fibM1}, fibM2 → ${fibM2}.`,
          6,
          { offset, fibM2, fibM1, fibM },
        );
      }
    }
    const last = offset + 1;
    if (fibM1 === 1 && last < n && last <= t.hi) {
      const v = t.probe(last);
      t.marks = new Map([[last, 'compare']]);
      t.pointers = [{ index: last, label: 'offset+1', tone: 'compare', above: true }];
      t.snap(
        `One candidate left: a[${last}] = ${v} ${v === t.target ? '=' : '≠'} ${t.target}.`,
        8,
        { offset, 'a[offset+1]': v },
      );
      if (v === t.target) return t.found(last, 8, { i: last });
    }
    t.notFound(9, { offset });
  }

  private bounds(t: SearchTracer): void {
    const n = t.a.length;
    const x = t.target;
    const search = (strict: boolean): number => {
      const name = strict ? 'upper' : 'lower';
      let lo = 0;
      let hi = n;
      t.lo = 0;
      t.hi = n - 1;
      t.marks = new Map();
      t.pointers = [];
      t.snap(
        strict
          ? `Now the upper bound: the first index whose value is strictly greater than ${x}. Same loop, but values equal to ${x} also send us right.`
          : `First the lower bound: the first index whose value is ≥ ${x}. The answer lies in [lo, hi) = [0, ${n}) – hi = n means "maybe past the end".`,
        strict ? 4 : 1,
        { lo, hi },
      );
      while (lo < hi && !t.rec.truncated) {
        const mid = Math.floor((lo + hi) / 2);
        const v = t.probe(mid);
        t.marks = new Map([[mid, 'compare']]);
        t.pointers = [
          { index: lo, label: 'lo', tone: 'active' },
          { index: Math.min(hi, n - 1), label: hi === n ? 'hi=n' : 'hi', tone: 'pivot' },
          { index: mid, label: 'mid', tone: 'compare', above: true },
        ];
        const calc = `⌊(${lo} + ${hi}) / 2⌋ = ${mid}`;
        t.snap(`${name} bound: mid = ${calc}; a[mid] = ${v}.`, 2, {
          search: name,
          lo,
          hi,
          mid: calc,
          'a[mid]': v,
        });
        const goRight = strict ? v <= x : v < x;
        if (goRight) {
          lo = mid + 1;
          t.lo = lo;
          t.marks = new Map();
          t.snap(
            `${v} ${strict ? '≤' : '<'} ${x}, so index ${mid} cannot be the ${name} bound – the answer is to its right: lo = ${mid} + 1 = ${lo}.`,
            strict ? 5 : 3,
            { search: name, lo, hi },
          );
        } else {
          hi = mid;
          t.hi = hi - 1;
          t.marks = new Map();
          t.snap(
            `${v} ${strict ? '>' : '≥'} ${x}, so index ${mid} could be the ${name} bound – but something further left might be too: hi = ${mid}.`,
            strict ? 5 : 3,
            { search: name, lo, hi },
          );
        }
      }
      return lo;
    };

    const lower = search(false);
    t.lo = 0;
    t.hi = n - 1;
    t.marks = new Map(lower < n ? [[lower, 'pivot']] : []);
    t.pointers = lower < n ? [{ index: lower, label: 'lower', tone: 'pivot', above: true }] : [];
    t.snap(
      `lo = hi = ${lower} → lower bound = ${lower}${lower === n ? ' (past the end: every value is smaller)' : ` (a[${lower}] = ${t.a[lower]})`}.`,
      3,
      { lower },
    );
    const upper = search(true);
    const count = upper - lower;
    t.bounds = { lower, upper };
    t.lo = 0;
    t.hi = n - 1;
    t.pointers = [
      ...(lower < n ? [{ index: lower, label: 'lower', tone: 'pivot' as const, above: true }] : []),
      ...(upper < n
        ? [{ index: upper, label: 'upper', tone: 'active' as const, above: true }]
        : []),
    ];
    if (count > 0) {
      t.result = lower;
      t.marks = new Map(
        Array.from({ length: count }, (_, k): [number, VisualState] => [lower + k, 'found']),
      );
      t.snap(
        `lower = ${lower}, upper = ${upper} → ${x} appears upper − lower = ${upper} − ${lower} = ${count} time${count === 1 ? '' : 's'} (indices ${lower}..${upper - 1}). Probes: ${t.probes}.`,
        6,
        { lower, upper, count: `${upper} − ${lower} = ${count}` },
      );
    } else {
      t.result = null;
      t.marks = new Map();
      t.snap(
        `lower = upper = ${lower} → ${x} occurs 0 times. It would be inserted at index ${lower} to keep the array sorted. Probes: ${t.probes}.`,
        6,
        { lower, upper, count: 0 },
      );
    }
  }
}
