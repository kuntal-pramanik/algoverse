import { Injectable } from '@angular/core';
import { CallTracker } from '../../../shared/player/calls';
import { AlgorithmInfo, Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { BarDatum } from '../../../ui/bar-chart/bar-chart';
import { InputPreset, SortAlgorithmId, SortItem, SortState } from '../models/sorting';
import {
  HYBRID_INFO,
  HYBRID_INTRO,
  dualPivotQuick,
  introsort,
  threeWayQuick,
  timsort,
} from './sorting-engine-hybrid';

type Vars = Record<string, VarValue>;

const INFO: Record<SortAlgorithmId, AlgorithmInfo> = {
  ...HYBRID_INFO,
  bubble: {
    id: 'bubble',
    name: 'Bubble Sort',
    pseudocode: [
      'for i ← 0 to n − 2',
      '  swapped ← false',
      '  for j ← 0 to n − i − 2',
      '    if a[j] > a[j + 1]',
      '      swap(a[j], a[j + 1]); swapped ← true',
      '  a[n − i − 1] is in its final place',
      '  if not swapped: break',
    ],
  },
  selection: {
    id: 'selection',
    name: 'Selection Sort',
    pseudocode: [
      'for i ← 0 to n − 2',
      '  min ← i',
      '  for j ← i + 1 to n − 1',
      '    if a[j] < a[min]',
      '      min ← j',
      '  swap(a[i], a[min])',
      '  a[i] is in its final place',
    ],
  },
  insertion: {
    id: 'insertion',
    name: 'Insertion Sort',
    pseudocode: [
      'for i ← 1 to n − 1',
      '  key ← a[i]; j ← i − 1',
      '  while j ≥ 0 and a[j] > key',
      '    a[j + 1] ← a[j]; j ← j − 1',
      '  a[j + 1] ← key',
    ],
  },
  cocktail: {
    id: 'cocktail',
    name: 'Cocktail Shaker Sort',
    pseudocode: [
      'start ← 0; end ← n − 1',
      'do  swapped ← false',
      '  for i ← start to end − 1      ▸ forward pass',
      '    if a[i] > a[i + 1]: swap; swapped ← true',
      '  end ← end − 1',
      '  for i ← end − 1 down to start ◂ backward pass',
      '    if a[i] > a[i + 1]: swap; swapped ← true',
      '  start ← start + 1',
      'while swapped',
    ],
  },
  shell: {
    id: 'shell',
    name: 'Shell Sort',
    pseudocode: [
      'gap ← ⌊n / 2⌋',
      'while gap > 0',
      '  for i ← gap to n − 1',
      '    j ← i',
      '    while j ≥ gap and a[j − gap] > a[j]',
      '      swap(a[j], a[j − gap]); j ← j − gap',
      '  gap ← ⌊gap / 2⌋',
    ],
  },
  merge: {
    id: 'merge',
    name: 'Merge Sort',
    pseudocode: [
      'mergeSort(a, lo, hi)',
      '  if lo ≥ hi: return',
      '  mid ← ⌊(lo + hi) / 2⌋',
      '  mergeSort(a, lo, mid); mergeSort(a, mid + 1, hi)',
      '  L ← a[lo..mid]; R ← a[mid+1..hi]',
      '  while L and R are non-empty',
      '    a[k++] ← smaller of L.head, R.head',
      '  append what is left of L or R',
    ],
  },
  quick: {
    id: 'quick',
    name: 'Quick Sort (Lomuto)',
    pseudocode: [
      'quickSort(a, lo, hi)',
      '  if lo < hi',
      '    pivot ← a[hi]; i ← lo − 1',
      '    for j ← lo to hi − 1',
      '      if a[j] < pivot',
      '        i ← i + 1; swap(a[i], a[j])',
      '    swap(a[i + 1], a[hi]); p ← i + 1',
      '    quickSort(a, lo, p − 1)',
      '    quickSort(a, p + 1, hi)',
    ],
  },
  heap: {
    id: 'heap',
    name: 'Heap Sort',
    pseudocode: [
      'for i ← ⌊n/2⌋ − 1 down to 0: siftDown(i, n)',
      'for end ← n − 1 down to 1',
      '  swap(a[0], a[end])        ▸ max goes last',
      '  siftDown(0, end)',
      'siftDown(i, size):',
      '  largest ← max of i, 2i+1, 2i+2 (within size)',
      '  if largest ≠ i: swap(a[i], a[largest]); recurse',
    ],
  },
  counting: {
    id: 'counting',
    name: 'Counting Sort',
    pseudocode: [
      'lo ← min(a); hi ← max(a)',
      'count[0 .. hi − lo] ← 0',
      'for x in a: count[x − lo] ← count[x − lo] + 1',
      'k ← 0',
      'for v ← lo to hi',
      '  while count[v − lo] > 0',
      '    a[k] ← v; k ← k + 1; count[v − lo] −= 1',
    ],
  },
  radix: {
    id: 'radix',
    name: 'Radix Sort (LSD, base 10)',
    pseudocode: [
      'for exp ← 1; max / exp > 0; exp ← exp × 10',
      '  bucket[0..9] ← empty lists',
      '  for x in a',
      '    d ← ⌊x / exp⌋ mod 10; bucket[d].push(x)',
      '  a ← bucket[0] ++ bucket[1] ++ … ++ bucket[9]',
    ],
  },
  comb: {
    id: 'comb',
    name: 'Comb Sort',
    pseudocode: [
      'gap ← n; sorted ← false',
      'while not sorted',
      '  gap ← ⌊gap / 1.3⌋; if gap ≤ 1: gap ← 1; sorted ← true',
      '  for i ← 0 while i + gap < n',
      '    if a[i] > a[i + gap]',
      '      swap(a[i], a[i + gap]); sorted ← false',
    ],
  },
  gnome: {
    id: 'gnome',
    name: 'Gnome Sort',
    pseudocode: [
      'i ← 0',
      'while i < n',
      '  if i = 0 or a[i − 1] ≤ a[i]: i ← i + 1   ▸ step forward',
      '  else: swap(a[i − 1], a[i]); i ← i − 1  ▸ step back',
    ],
  },
  'odd-even': {
    id: 'odd-even',
    name: 'Odd-Even Sort',
    pseudocode: [
      'sorted ← false',
      'while not sorted',
      '  sorted ← true',
      '  for odd i: if a[i] > a[i + 1]: swap; sorted ← false',
      '  for even i: if a[i] > a[i + 1]: swap; sorted ← false',
    ],
  },
  cycle: {
    id: 'cycle',
    name: 'Cycle Sort',
    pseudocode: [
      'for start ← 0 to n − 2',
      '  item ← a[start]',
      '  pos ← start + (number of smaller values right of start)',
      '  if pos = start: continue  ▸ already in place',
      '  while a[pos] = item: pos ← pos + 1  ▸ skip duplicates',
      '  write item into a[pos]; take the displaced value as the new item',
      '  repeat until the cycle closes at start',
    ],
  },
  pancake: {
    id: 'pancake',
    name: 'Pancake Sort',
    pseudocode: [
      'for size ← n down to 2',
      '  m ← index of the max in a[0 .. size − 1]',
      '  if m = size − 1: continue  ▸ already at the bottom',
      '  flip(m)         ▸ max comes to the top',
      '  flip(size − 1)  ▸ max sinks to the bottom',
    ],
  },
  bucket: {
    id: 'bucket',
    name: 'Bucket Sort',
    pseudocode: [
      'k ← number of buckets; lo ← min(a); hi ← max(a)',
      'for x in a: b ← ⌊(x − lo) · k / (hi − lo + 1)⌋; bucket[b].push(x)',
      'for each bucket: insertion-sort it',
      '  a ← a ++ bucket   ▸ gather in bucket order',
    ],
  },
};

/** Beginner-level explanation of the strategy, shown on the first frame. */
const INTRO: Record<SortAlgorithmId, string> = {
  ...HYBRID_INTRO,
  bubble:
    'Goal: sort ascending. Bubble sort compares neighbours and swaps them if the left one is bigger – each pass pushes the largest remaining value to the end.',
  selection:
    'Goal: sort ascending. Selection sort scans the unsorted part for its smallest value and swaps it to the front – one position is fixed per pass.',
  insertion:
    'Goal: sort ascending. Insertion sort grows a sorted prefix on the left; each new key slides left past bigger values until it fits – like sorting playing cards in your hand.',
  cocktail:
    'Goal: sort ascending. Cocktail sort is bubble sort in both directions: a forward pass pushes the max right, a backward pass pushes the min left.',
  shell:
    'Goal: sort ascending. Shell sort first insertion-sorts elements far apart (a big "gap"), then shrinks the gap – far-away values move quickly into the right region.',
  merge:
    'Goal: sort ascending. Merge sort splits the array in halves until pieces have one element (already sorted), then merges sorted pieces by repeatedly taking the smaller head.',
  quick:
    'Goal: sort ascending. Quick sort picks a pivot (the last element), moves everything smaller to its left, puts the pivot in its final spot, then sorts both sides the same way.',
  heap: 'Goal: sort ascending. Heap sort arranges the array as a max-heap (each parent ≥ its children, so the max is at index 0), then repeatedly swaps the max to the end and repairs the heap.',
  counting:
    'Goal: sort ascending without comparing elements. Counting sort counts how many times each value occurs, then writes the values back in order using those counts.',
  radix:
    'Goal: sort ascending without comparing elements. Radix sort distributes numbers into 10 buckets by one digit at a time (ones, then tens, …); stable buckets keep earlier work intact.',
  comb: 'Goal: sort ascending. Comb sort is bubble sort with a big gap that shrinks by 1.3 each pass – small values stuck at the end ("turtles") jump left quickly instead of crawling one step at a time.',
  gnome:
    'Goal: sort ascending. Gnome sort walks along the row: if the pair before it is in order it steps forward, otherwise it swaps and steps back – like a gnome sorting flower pots.',
  'odd-even':
    'Goal: sort ascending. Odd-even sort alternates two phases: compare pairs starting at odd indices, then pairs at even indices. The pairs never overlap, which makes it ideal for parallel hardware.',
  cycle:
    "Goal: sort ascending with the fewest possible writes. Cycle sort counts how many values are smaller than an item – that count IS the item's final position – and writes it there directly.",
  pancake:
    'Goal: sort ascending using only "flips" that reverse the top of the stack. Find the largest pancake, flip it to the top, then flip it to the bottom; repeat on the rest.',
  bucket:
    'Goal: sort ascending by distribution. Bucket sort drops each value into a range bucket, sorts every small bucket, then concatenates them – fast when values are spread evenly.',
};

/** Algorithms whose frames carry the call stack and recursion tree. */
const RECURSIVE: ReadonlySet<SortAlgorithmId> = new Set([
  'merge',
  'quick',
  'three-way-quick',
  'dual-pivot',
  'introsort',
]);

/** Compact tree label for a range: "3–7", "4" or "∅". */
function rangeLabel(lo: number, hi: number): string {
  if (lo > hi) return '∅';
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

/** Records a sorting run as frames. */
export class SortTracer {
  readonly rec = new FrameRecorder<SortState>();
  readonly sorted = new Set<number>();
  marks = new Map<number, VisualState>();
  aux: BarDatum[] | undefined;
  auxLabel: string | undefined;
  comparisons = 0;
  writes = 0;
  /** Set for recursive algorithms so frames carry the call stack / recursion tree. */
  calls: CallTracker | undefined;

  constructor(public items: SortItem[]) {}

  get n(): number {
    return this.items.length;
  }

  value(i: number): number {
    return this.items[i].value;
  }

  mark(...entries: [number, VisualState][]): void {
    this.marks = new Map(entries);
  }

  snap(note: string, line: number, vars: Vars = {}): boolean {
    const bars = this.items.map<BarDatum>((it, i) => ({
      id: it.id,
      value: it.value,
      state: this.marks.get(i) ?? (this.sorted.has(i) ? 'sorted' : 'default'),
    }));
    return this.rec.add({
      state: {
        bars,
        aux: this.aux ? [...this.aux] : undefined,
        auxLabel: this.auxLabel,
        comparisons: this.comparisons,
        writes: this.writes,
      },
      note,
      line,
      vars: { ...vars, comparisons: this.comparisons, writes: this.writes },
      calls: this.calls?.snapshot(),
    });
  }

  /** Marks i/j as compared, records a frame, returns a[i] > a[j]. */
  greater(
    i: number,
    j: number,
    line: number,
    vars: Vars = {},
    extra: [number, VisualState][] = [],
  ): boolean {
    this.comparisons++;
    const gt = this.value(i) > this.value(j);
    this.mark(...extra, [i, 'compare'], [j, 'compare']);
    this.snap(
      gt
        ? `Compare a[${i}] = ${this.value(i)} with a[${j}] = ${this.value(j)}: ${this.value(i)} > ${this.value(j)}, the bigger value is on the left – out of order, so they must swap.`
        : `Compare a[${i}] = ${this.value(i)} with a[${j}] = ${this.value(j)}: ${this.value(i)} ≤ ${this.value(j)} – already in order, nothing to do.`,
      line,
      vars,
    );
    return gt;
  }

  swap(i: number, j: number, line: number, vars: Vars = {}, note?: string): void {
    if (i === j) return;
    const a = this.items;
    [a[i], a[j]] = [a[j], a[i]];
    this.writes += 2;
    this.mark([i, 'swap'], [j, 'swap']);
    this.snap(
      note ?? `Swap a[${i}] and a[${j}] → ${a[i].value} now before ${a[j].value}.`,
      line,
      vars,
    );
  }

  done(): Frame<SortState>[] {
    this.marks = new Map();
    for (let i = 0; i < this.n; i++) this.sorted.add(i);
    this.snap(
      this.rec.truncated
        ? 'Frame limit reached – showing the sorted result.'
        : `Sorted! ${this.comparisons} comparisons and ${this.writes} writes.`,
      -1,
    );
    return this.rec.frames();
  }
}

/** Pure frame generators for every sorting algorithm. */
@Injectable({ providedIn: 'root' })
export class SortingEngine {
  info(id: SortAlgorithmId): AlgorithmInfo {
    return INFO[id];
  }

  /** Deterministic input for a preset. */
  createInput(preset: InputPreset, size: number, seed = 11): number[] {
    const rand = seededRandom(seed);
    const n = Math.max(2, size);
    switch (preset) {
      case 'nearly-sorted': {
        const base = Array.from({ length: n }, (_, i) => Math.round(5 + (i * 90) / n));
        for (let k = 0; k < Math.max(1, Math.floor(n / 8)); k++) {
          const i = randomInt(rand, 0, n - 2);
          [base[i], base[i + 1]] = [base[i + 1], base[i]];
        }
        return base;
      }
      case 'reversed':
        return Array.from({ length: n }, (_, i) => Math.round(95 - (i * 90) / n));
      case 'few-unique': {
        const pool = [12, 35, 58, 81];
        return Array.from({ length: n }, () => pool[randomInt(rand, 0, pool.length - 1)]);
      }
      default:
        return Array.from({ length: n }, () => randomInt(rand, 3, 99));
    }
  }

  generate(id: SortAlgorithmId, values: readonly number[]): Frame<SortState>[] {
    const t = new SortTracer(
      values.map((value, idx) => ({ id: idx, value: Math.max(0, Math.round(value)) })),
    );
    // recursive algorithms show the call stack / recursion tree from the first step
    if (RECURSIVE.has(id)) t.calls = new CallTracker();
    t.snap(`${INTRO[id]} (n = ${values.length})`, 0, { n: values.length });
    switch (id) {
      case 'bubble':
        this.bubble(t);
        break;
      case 'selection':
        this.selection(t);
        break;
      case 'insertion':
        this.insertion(t);
        break;
      case 'cocktail':
        this.cocktail(t);
        break;
      case 'shell':
        this.shell(t);
        break;
      case 'merge':
        this.mergeSort(t, 0, t.n - 1);
        break;
      case 'quick':
        this.quickSort(t, 0, t.n - 1);
        break;
      case 'heap':
        this.heap(t);
        break;
      case 'counting':
        this.counting(t);
        break;
      case 'radix':
        this.radix(t);
        break;
      case 'comb':
        this.comb(t);
        break;
      case 'gnome':
        this.gnome(t);
        break;
      case 'odd-even':
        this.oddEven(t);
        break;
      case 'cycle':
        this.cycleSort(t);
        break;
      case 'pancake':
        this.pancake(t);
        break;
      case 'bucket':
        this.bucket(t);
        break;
      case 'three-way-quick':
        threeWayQuick(t, 0, t.n - 1);
        break;
      case 'dual-pivot':
        dualPivotQuick(t, 0, t.n - 1);
        break;
      case 'introsort':
        introsort(t);
        break;
      case 'timsort':
        timsort(t);
        break;
    }
    return t.done();
  }

  // ── comparison sorts ─────────────────────────────────────────────

  private bubble(t: SortTracer): void {
    const n = t.n;
    for (let i = 0; i < n - 1; i++) {
      let swapped = false;
      for (let j = 0; j < n - i - 1; j++) {
        if (t.greater(j, j + 1, 3, { i, j })) {
          t.swap(j, j + 1, 4, { i, j, swapped: true });
          swapped = true;
        }
        if (t.rec.truncated) return;
      }
      t.sorted.add(n - i - 1);
      t.mark();
      t.snap(`Largest remaining value ${t.value(n - i - 1)} bubbled to index ${n - i - 1}.`, 5, {
        i,
        swapped,
      });
      if (!swapped) {
        t.snap('No swaps in this pass – the array is already sorted, stop early.', 6, {
          i,
          swapped,
        });
        return;
      }
    }
  }

  private selection(t: SortTracer): void {
    const n = t.n;
    for (let i = 0; i < n - 1; i++) {
      let min = i;
      t.mark([i, 'active']);
      t.snap(`Pass ${i + 1}: assume a[${i}] = ${t.value(i)} is the minimum.`, 1, { i, min });
      for (let j = i + 1; j < n; j++) {
        t.comparisons++;
        const smaller = t.value(j) < t.value(min);
        t.mark([i, 'active'], [min, 'pivot'], [j, 'compare']);
        t.snap(
          `Is a[${j}] = ${t.value(j)} < current min ${t.value(min)}? ${smaller ? 'Yes' : 'No'}.`,
          3,
          { i, j, min },
        );
        if (smaller) {
          min = j;
          t.mark([i, 'active'], [min, 'pivot']);
          t.snap(`New minimum ${t.value(min)} at index ${min}.`, 4, { i, j, min });
        }
        if (t.rec.truncated) return;
      }
      t.swap(
        i,
        min,
        5,
        { i, min },
        min === i ? undefined : `Swap minimum ${t.value(i === min ? i : min)} into position ${i}.`,
      );
      t.sorted.add(i);
      t.mark();
      t.snap(`a[${i}] = ${t.value(i)} is now in its final place.`, 6, { i });
    }
  }

  private insertion(t: SortTracer): void {
    const n = t.n;
    t.sorted.add(0);
    for (let i = 1; i < n; i++) {
      const key = t.value(i);
      t.mark([i, 'active']);
      t.snap(`Pick key = ${key} (a[${i}]) and insert it into the sorted prefix.`, 1, {
        i,
        key,
        j: i - 1,
      });
      let j = i - 1;
      while (j >= 0) {
        t.comparisons++;
        t.mark([j, 'compare'], [j + 1, 'active']);
        const bigger = t.value(j) > key;
        t.snap(
          `Is a[${j}] = ${t.value(j)} > key ${key}? ${bigger ? 'Yes → shift right' : 'No → stop'}.`,
          2,
          { i, key, j },
        );
        if (!bigger) break;
        t.swap(j, j + 1, 3, { i, key, j }, `Shift ${t.value(j)} one slot right.`);
        j--;
        if (t.rec.truncated) return;
      }
      t.sorted.add(i);
      t.mark([j + 1, 'found']);
      t.snap(`Place key ${key} at index ${j + 1}.`, 4, { i, key, j });
    }
  }

  private cocktail(t: SortTracer): void {
    let start = 0;
    let end = t.n - 1;
    let swapped = true;
    while (swapped) {
      swapped = false;
      for (let i = start; i < end; i++) {
        if (t.greater(i, i + 1, 3, { start, end, i, dir: '→' })) {
          t.swap(i, i + 1, 3, { start, end, i, dir: '→' });
          swapped = true;
        }
        if (t.rec.truncated) return;
      }
      t.sorted.add(end);
      end--;
      t.mark();
      t.snap(`Forward pass done – max settled at index ${end + 1}.`, 4, { start, end });
      if (!swapped) break;
      swapped = false;
      for (let i = end - 1; i >= start; i--) {
        if (t.greater(i, i + 1, 6, { start, end, i, dir: '←' })) {
          t.swap(i, i + 1, 6, { start, end, i, dir: '←' });
          swapped = true;
        }
        if (t.rec.truncated) return;
      }
      t.sorted.add(start);
      start++;
      t.mark();
      t.snap(`Backward pass done – min settled at index ${start - 1}.`, 7, { start, end });
    }
  }

  private shell(t: SortTracer): void {
    const n = t.n;
    for (let gap = Math.floor(n / 2); gap > 0; gap = Math.floor(gap / 2)) {
      t.mark();
      t.snap(`Gap = ${gap}: insertion-sort every ${gap}-apart subsequence.`, 1, { gap });
      for (let i = gap; i < n; i++) {
        let j = i;
        while (j >= gap && t.greater(j - gap, j, 4, { gap, i, j })) {
          t.swap(j, j - gap, 5, { gap, i, j });
          j -= gap;
          if (t.rec.truncated) return;
        }
      }
    }
  }

  /** Records the call in the recursion tree around the actual work. */
  private mergeSort(t: SortTracer, lo: number, hi: number): void {
    t.calls?.enter(`mergeSort(${lo}, ${hi})`, rangeLabel(lo, hi));
    this.mergeSortBody(t, lo, hi);
    t.calls?.exit(lo >= hi ? 'base case – one element' : `[${lo}..${hi}] sorted`);
  }

  private mergeSortBody(t: SortTracer, lo: number, hi: number): void {
    if (lo >= hi || t.rec.truncated) return;
    const mid = Math.floor((lo + hi) / 2);
    t.mark(
      ...range(lo, hi).map<[number, VisualState]>((k) => [k, k <= mid ? 'active' : 'frontier']),
    );
    t.snap(`Split [${lo}..${hi}] into [${lo}..${mid}] and [${mid + 1}..${hi}].`, 2, {
      lo,
      mid,
      hi,
    });
    this.mergeSort(t, lo, mid);
    this.mergeSort(t, mid + 1, hi);
    if (t.rec.truncated) return;

    let left = t.items.slice(lo, mid + 1);
    let right = t.items.slice(mid + 1, hi + 1);
    const merged: SortItem[] = [];
    const layout = () => {
      const order = [...merged, ...left, ...right];
      t.items.splice(lo, order.length, ...order);
    };
    t.snap(`Merge sorted halves [${lo}..${mid}] and [${mid + 1}..${hi}].`, 4, { lo, mid, hi });
    while (left.length && right.length) {
      const k = lo + merged.length;
      const li = k;
      const ri = k + left.length;
      t.comparisons++;
      t.mark(
        [li, 'compare'],
        [ri, 'compare'],
        ...range(lo, k - 1).map<[number, VisualState]>((x) => [x, 'found']),
      );
      const takeLeft = left[0].value <= right[0].value;
      t.snap(
        `Compare heads L = ${left[0].value} and R = ${right[0].value} → take ${takeLeft ? left[0].value : right[0].value}.`,
        5,
        { lo, hi, k, 'L.head': left[0].value, 'R.head': right[0].value },
      );
      if (takeLeft) {
        merged.push(left[0]);
        left = left.slice(1);
      } else {
        merged.push(right[0]);
        right = right.slice(1);
      }
      t.writes++;
      layout();
      t.mark([k, 'swap'], ...range(lo, k - 1).map<[number, VisualState]>((x) => [x, 'found']));
      t.snap(`Write ${t.value(k)} into a[${k}].`, 6, { lo, hi, k });
      if (t.rec.truncated) return;
    }
    merged.push(...left, ...right);
    t.writes += left.length + right.length;
    left = [];
    right = [];
    layout();
    t.mark(...range(lo, hi).map<[number, VisualState]>((x) => [x, 'found']));
    t.snap(`Append the leftovers – range [${lo}..${hi}] is merged.`, 7, { lo, hi });
    if (lo === 0 && hi === t.n - 1) range(lo, hi).forEach((x) => t.sorted.add(x));
  }

  /** Records the call in the recursion tree around the actual work. */
  private quickSort(t: SortTracer, lo: number, hi: number): void {
    t.calls?.enter(`quickSort(${lo}, ${hi})`, rangeLabel(lo, hi));
    this.quickSortBody(t, lo, hi);
    t.calls?.exit(lo >= hi ? 'base case – nothing to split' : `[${lo}..${hi}] sorted`);
  }

  private quickSortBody(t: SortTracer, lo: number, hi: number): void {
    if (t.rec.truncated) return;
    if (lo >= hi) {
      if (lo === hi) t.sorted.add(lo);
      return;
    }
    const pivot = t.value(hi);
    let i = lo - 1;
    t.mark([hi, 'pivot']);
    t.snap(`Partition [${lo}..${hi}] around pivot ${pivot} (last element).`, 2, {
      lo,
      hi,
      pivot,
      i,
    });
    for (let j = lo; j < hi; j++) {
      t.comparisons++;
      const less = t.value(j) < pivot;
      t.mark(
        [hi, 'pivot'],
        [j, 'compare'],
        ...(i >= lo ? ([[i, 'active']] as [number, VisualState][]) : []),
      );
      t.snap(`Is a[${j}] = ${t.value(j)} < pivot ${pivot}? ${less ? 'Yes' : 'No'}.`, 4, {
        lo,
        hi,
        pivot,
        i,
        j,
      });
      if (less) {
        i++;
        t.swap(
          i,
          j,
          5,
          { lo, hi, pivot, i, j },
          i === j ? undefined : `Move ${t.value(j)} into the "< pivot" zone at index ${i}.`,
        );
        if (i === j) {
          t.mark([hi, 'pivot'], [i, 'active']);
          t.snap(`${t.value(i)} already sits in the "< pivot" zone (i = ${i}).`, 5, {
            lo,
            hi,
            pivot,
            i,
            j,
          });
        }
      }
      if (t.rec.truncated) return;
    }
    const p = i + 1;
    t.swap(p, hi, 6, { lo, hi, pivot, p }, `Place pivot ${pivot} at index ${p}.`);
    t.sorted.add(p);
    t.mark([p, 'found']);
    t.snap(`Pivot ${pivot} is in its final position ${p}.`, 6, { lo, hi, pivot, p });
    this.quickSort(t, lo, p - 1);
    this.quickSort(t, p + 1, hi);
  }

  private heap(t: SortTracer): void {
    const n = t.n;
    const siftDown = (start: number, size: number) => {
      let i = start;
      while (!t.rec.truncated) {
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        let largest = i;
        const cmp: [number, VisualState][] = [[i, 'active']];
        if (l < size) cmp.push([l, 'compare']);
        if (r < size) cmp.push([r, 'compare']);
        if (l < size) {
          t.comparisons++;
          if (t.value(l) > t.value(largest)) largest = l;
        }
        if (r < size) {
          t.comparisons++;
          if (t.value(r) > t.value(largest)) largest = r;
        }
        t.mark(...cmp);
        t.snap(
          `Node a[${i}] = ${t.value(i)} vs children ${l < size ? t.value(l) : '–'}, ${r < size ? t.value(r) : '–'} → largest is ${t.value(largest)}.`,
          5,
          { i, left: l, right: r, largest, size },
        );
        if (largest === i) return;
        t.swap(i, largest, 6, { i, largest, size });
        i = largest;
      }
    };
    for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
      t.mark([i, 'active']);
      t.snap(`Build max-heap: sift down index ${i}.`, 0, { i });
      siftDown(i, n);
    }
    t.mark();
    t.snap(`Max-heap built – the maximum ${t.value(0)} is at the root a[0].`, 0);
    for (let end = n - 1; end > 0 && !t.rec.truncated; end--) {
      t.swap(0, end, 2, { end }, `Move max ${t.value(0)} to the end (index ${end}).`);
      t.sorted.add(end);
      siftDown(0, end);
    }
  }

  // ── non-comparison sorts ─────────────────────────────────────────

  private counting(t: SortTracer): void {
    const values = t.items.map((x) => x.value);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const count = new Array<number>(hi - lo + 1).fill(0);
    const showAux = () =>
      (t.aux = count.map((c, k) => ({
        id: 100_000 + k,
        value: c,
        caption: String(lo + k),
        state: 'default' as VisualState,
      })));
    t.auxLabel = 'count[v]';
    showAux();
    t.snap(`Range is ${lo}..${hi} → ${count.length} counters.`, 1, { lo, hi });
    for (let i = 0; i < t.n; i++) {
      count[t.value(i) - lo]++;
      showAux();
      t.aux = t.aux!.map((b, k) => (k === t.value(i) - lo ? { ...b, state: 'active' } : b));
      t.mark([i, 'active']);
      t.snap(`Count ${t.value(i)} → count[${t.value(i)}] = ${count[t.value(i) - lo]}.`, 2, {
        i,
        x: t.value(i),
      });
      if (t.rec.truncated) return;
    }
    const remaining = [...t.items];
    const placed: SortItem[] = [];
    for (let v = lo; v <= hi; v++) {
      while (count[v - lo] > 0) {
        const idx = remaining.findIndex((x) => x.value === v);
        placed.push(remaining.splice(idx, 1)[0]);
        count[v - lo]--;
        t.writes++;
        t.items = [...placed, ...remaining];
        const k = placed.length - 1;
        t.sorted.add(k);
        showAux();
        t.aux = t.aux!.map((b, kk) => (kk === v - lo ? { ...b, state: 'swap' } : b));
        t.mark([k, 'swap']);
        t.snap(`Write ${v} to a[${k}] and decrement count[${v}] to ${count[v - lo]}.`, 6, { v, k });
        if (t.rec.truncated) return;
      }
    }
  }

  private radix(t: SortTracer): void {
    const max = Math.max(...t.items.map((x) => x.value));
    t.auxLabel = 'bucket sizes (digit 0–9)';
    for (let exp = 1; Math.floor(max / exp) > 0; exp *= 10) {
      const buckets: SortItem[][] = Array.from({ length: 10 }, () => []);
      const showAux = (hot = -1) =>
        (t.aux = buckets.map((b, d) => ({
          id: 200_000 + d,
          value: b.length,
          caption: String(d),
          state: (d === hot ? 'active' : 'default') as VisualState,
        })));
      showAux();
      t.mark();
      t.snap(
        `Pass for the ${exp === 1 ? 'ones' : exp === 10 ? 'tens' : 'hundreds'} digit (exp = ${exp}).`,
        0,
        { exp },
      );
      for (let i = 0; i < t.n; i++) {
        const d = Math.floor(t.value(i) / exp) % 10;
        buckets[d].push(t.items[i]);
        showAux(d);
        t.mark([i, 'active']);
        t.snap(`${t.value(i)}: ⌊${t.value(i)} / ${exp}⌋ mod 10 = ${d} → bucket ${d}.`, 3, {
          exp,
          x: t.value(i),
          d,
        });
        if (t.rec.truncated) return;
      }
      t.items = buckets.flat();
      t.writes += t.n;
      showAux();
      t.mark(...t.items.map<[number, VisualState]>((_, k) => [k, 'frontier']));
      t.snap('Concatenate buckets 0 → 9 (stable) – elements slide into their new order.', 4, {
        exp,
      });
    }
  }

  // ── extra comparison sorts ───────────────────────────────────────

  private comb(t: SortTracer): void {
    const n = t.n;
    let gap = n;
    let sorted = false;
    t.snap(`Start with gap = n = ${n}. Each pass shrinks it by the factor 1.3.`, 0, { gap });
    while (!sorted && !t.rec.truncated) {
      const was = gap;
      gap = Math.floor(gap / 1.3);
      if (gap <= 1) {
        gap = 1;
        sorted = true;
      }
      t.mark();
      t.snap(
        gap === 1
          ? `gap = ⌊${was} / 1.3⌋ → 1: this is now a plain bubble pass. If it makes no swap, we are done.`
          : `gap = ⌊${was} / 1.3⌋ = ${gap}: compare elements ${gap} positions apart so small values far right can jump left quickly.`,
        2,
        { gap },
      );
      for (let i = 0; i + gap < n; i++) {
        if (t.greater(i, i + gap, 4, { gap, i, 'i + gap': i + gap })) {
          t.swap(
            i,
            i + gap,
            5,
            { gap, i },
            `Swap a[${i}] and a[${i + gap}] – the smaller value jumps ${gap} places left.`,
          );
          sorted = false;
        }
        if (t.rec.truncated) return;
      }
    }
  }

  private gnome(t: SortTracer): void {
    const n = t.n;
    let i = 0;
    while (i < n && !t.rec.truncated) {
      if (i === 0) {
        t.mark([0, 'active']);
        t.snap('At the start of the row there is nothing to the left – step forward.', 2, { i });
        i++;
        continue;
      }
      t.comparisons++;
      const ok = t.value(i - 1) <= t.value(i);
      t.mark([i - 1, 'compare'], [i, 'active']);
      t.snap(
        ok
          ? `a[${i - 1}] = ${t.value(i - 1)} ≤ a[${i}] = ${t.value(i)} – this pair is in order, so the gnome steps forward.`
          : `a[${i - 1}] = ${t.value(i - 1)} > a[${i}] = ${t.value(i)} – out of order!`,
        ok ? 2 : 3,
        { i },
      );
      if (ok) {
        i++;
      } else {
        t.swap(i - 1, i, 3, { i }, `Swap them and step back to re-check the new pair on the left.`);
        i--;
      }
    }
  }

  private oddEven(t: SortTracer): void {
    const n = t.n;
    let sorted = false;
    let round = 0;
    while (!sorted && !t.rec.truncated) {
      sorted = true;
      round++;
      for (const start of [1, 0]) {
        t.mark();
        t.snap(
          `Round ${round}, ${start === 1 ? 'odd' : 'even'} phase: compare pairs (${start},${start + 1}), (${start + 2},${start + 3}), … – they don't overlap, so a parallel machine could do them all at once.`,
          start === 1 ? 3 : 4,
          { round, phase: start === 1 ? 'odd' : 'even' },
        );
        for (let i = start; i + 1 < n; i += 2) {
          if (t.greater(i, i + 1, start === 1 ? 3 : 4, { round, i })) {
            t.swap(i, i + 1, start === 1 ? 3 : 4, { round, i });
            sorted = false;
          }
          if (t.rec.truncated) return;
        }
      }
      if (sorted) {
        t.mark();
        t.snap(`Round ${round} made no swap in either phase – the array is sorted.`, 1, { round });
      }
    }
  }

  private cycleSort(t: SortTracer): void {
    const n = t.n;
    for (let start = 0; start < n - 1 && !t.rec.truncated; start++) {
      let guard = 0;
      while (guard++ < n + 2) {
        const item = t.value(start);
        let pos = start;
        const smaller: [number, VisualState][] = [];
        for (let i = start + 1; i < n; i++) {
          t.comparisons++;
          if (t.value(i) < item) {
            pos++;
            smaller.push([i, 'compare']);
          }
        }
        t.mark([start, 'active'], ...smaller);
        t.snap(
          `item = a[${start}] = ${item}. ${smaller.length} value${smaller.length === 1 ? ' is' : 's are'} smaller to its right, so its final position is ${start} + ${smaller.length} = ${pos}.`,
          2,
          { start, item, pos },
        );
        if (pos === start) {
          t.sorted.add(start);
          t.mark([start, 'found']);
          t.snap(
            `${item} already sits in its final position ${start} – move to the next start.`,
            3,
            { start, item },
          );
          break;
        }
        while (t.value(pos) === item) pos++;
        t.swap(
          start,
          pos,
          5,
          { start, item, pos },
          `Write ${item} straight into its final position ${pos} (one write); the value that was there comes back to position ${start}.`,
        );
        t.writes -= 1; // cycle sort writes each element once – count one write per placement
        t.sorted.add(pos);
      }
    }
  }

  private pancake(t: SortTracer): void {
    const n = t.n;
    const flip = (k: number, line: number, why: string) => {
      const prefix = t.items.slice(0, k + 1).reverse();
      t.items.splice(0, k + 1, ...prefix);
      t.writes += k + 1;
      t.mark(...range(0, k).map<[number, VisualState]>((x) => [x, 'swap']));
      t.snap(`flip(${k}): reverse the top ${k + 1} pancakes – ${why}`, line, { flip: k });
    };
    for (let size = n; size > 1 && !t.rec.truncated; size--) {
      let m = 0;
      for (let i = 1; i < size; i++) {
        t.comparisons++;
        t.mark([m, 'pivot'], [i, 'compare']);
        t.snap(
          `Looking for the largest of the first ${size}: is a[${i}] = ${t.value(i)} bigger than the current max ${t.value(m)}?`,
          1,
          { size, i, max: m },
        );
        if (t.value(i) > t.value(m)) m = i;
      }
      t.mark([m, 'pivot']);
      t.snap(`Largest of the unsorted stack is ${t.value(m)} at index ${m}.`, 1, { size, max: m });
      if (m !== size - 1) {
        if (m > 0) flip(m, 3, `${t.value(m)} is now on top.`);
        flip(size - 1, 4, `the largest pancake sinks to position ${size - 1}.`);
      } else {
        t.snap(
          `${t.value(m)} is already at the bottom of the unsorted stack – no flip needed.`,
          2,
          { size },
        );
      }
      t.sorted.add(size - 1);
    }
  }

  private bucket(t: SortTracer): void {
    const values = t.items.map((x) => x.value);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const k = Math.max(2, Math.min(8, Math.round(Math.sqrt(t.n))));
    const width = (hi - lo + 1) / k;
    const buckets: SortItem[][] = Array.from({ length: k }, () => []);
    const label = (b: number) =>
      `${Math.ceil(lo + b * width)}–${Math.ceil(lo + (b + 1) * width) - 1}`;
    const showAux = (hot = -1) =>
      (t.aux = buckets.map((items, b) => ({
        id: 300_000 + b,
        value: items.length,
        caption: label(b),
        state: (b === hot ? 'active' : 'default') as VisualState,
      })));
    t.auxLabel = 'bucket sizes (value ranges)';
    showAux();
    t.snap(
      `Values range from ${lo} to ${hi}. Use k = ${k} buckets, each covering about ${width.toFixed(1)} values.`,
      0,
      { lo, hi, k },
    );
    for (let i = 0; i < t.n && !t.rec.truncated; i++) {
      const x = t.value(i);
      const b = Math.min(k - 1, Math.floor(((x - lo) * k) / (hi - lo + 1)));
      buckets[b].push(t.items[i]);
      showAux(b);
      t.mark([i, 'active']);
      t.snap(
        `${x}: ⌊(${x} − ${lo}) · ${k} / ${hi - lo + 1}⌋ = ${b} → bucket ${b} (${label(b)}).`,
        1,
        { x, b },
      );
    }
    const placed: SortItem[] = [];
    for (let b = 0; b < k && !t.rec.truncated; b++) {
      const sortedBucket = [...buckets[b]].sort((a, c) => a.value - c.value);
      t.comparisons += Math.max(0, (sortedBucket.length * (sortedBucket.length - 1)) / 2);
      placed.push(...sortedBucket);
      const taken = new Set(placed.map((x) => x.id));
      t.items = [...placed, ...t.items.filter((x) => !taken.has(x.id))];
      t.writes += sortedBucket.length;
      for (let x = placed.length - sortedBucket.length; x < placed.length; x++) t.sorted.add(x);
      showAux(b);
      t.mark(
        ...range(placed.length - sortedBucket.length, placed.length - 1).map<[number, VisualState]>(
          (x) => [x, 'swap'],
        ),
      );
      t.snap(
        sortedBucket.length
          ? `Sort bucket ${b} (${label(b)}) with insertion sort → [${sortedBucket.map((x) => x.value).join(', ')}] and append it.`
          : `Bucket ${b} (${label(b)}) is empty – nothing to append.`,
        sortedBucket.length ? 3 : 2,
        { b, size: sortedBucket.length },
      );
    }
  }
}

const range = (a: number, b: number): number[] =>
  b < a ? [] : Array.from({ length: b - a + 1 }, (_, i) => a + i);
