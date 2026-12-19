import type { AlgorithmInfo } from '../../../shared/player/frame';
import type { VisualState } from '../../../shared/visual/visual-state';
import type { SortItem } from '../models/sorting';
// Type-only import keeps this file free of a runtime cycle with sorting-engine.ts.
import type { SortTracer } from './sorting-engine';

export type HybridSortId = 'three-way-quick' | 'dual-pivot' | 'introsort' | 'timsort';

/** Real libraries switch at about 16 (introsort) and use runs of 32–64 (timsort). */
const SMALL = 4;
const MIN_RUN = 4;

export const HYBRID_INFO: Record<HybridSortId, AlgorithmInfo> = {
  'three-way-quick': {
    id: 'three-way-quick',
    name: '3-Way Quick Sort',
    pseudocode: [
      'sort(lo, hi): if lo ≥ hi: return',
      '  pivot ← a[lo]; lt ← lo; i ← lo + 1; gt ← hi',
      '  while i ≤ gt',
      '    if a[i] < pivot: swap(a[lt], a[i]); lt++; i++',
      '    else if a[i] > pivot: swap(a[i], a[gt]); gt−−',
      '    else: i++                 ▸ equal: stays in the middle',
      '  a[lt … gt] is final        ▸ all copies of the pivot',
      '  sort(lo, lt − 1); sort(gt + 1, hi)',
    ],
  },
  'dual-pivot': {
    id: 'dual-pivot',
    name: 'Dual-Pivot Quick Sort',
    pseudocode: [
      'sort(lo, hi): if lo ≥ hi: return',
      '  if a[lo] > a[hi]: swap them; p ← a[lo]; q ← a[hi]',
      '  l ← lo + 1; k ← l; g ← hi − 1',
      '  while k ≤ g',
      '    if a[k] < p: swap(a[k], a[l]); l++',
      '    else if a[k] > q: swap(a[k], a[g]); g−−; look at a[k] again',
      '    k++',
      '  put p at l − 1 and q at g + 1   ▸ both final',
      '  sort the three parts: < p, between, > q',
    ],
  },
  introsort: {
    id: 'introsort',
    name: 'Introsort',
    pseudocode: [
      'limit ← 2 · ⌊log2 n⌋; sort(0, n − 1, limit)',
      'sort(lo, hi, limit):',
      '  small range: insertion sort; return',
      '  limit = 0: heap sort the range; return   ▸ quick sort went bad',
      '  p ← partition(lo, hi) around the median of three',
      '  sort(lo, p − 1, limit − 1); sort(p + 1, hi, limit − 1)',
    ],
  },
  timsort: {
    id: 'timsort',
    name: 'Timsort',
    pseudocode: [
      'while elements are left',
      '  find the next run (already ascending or descending part)',
      '  descending run: reverse it',
      '  shorter than minRun: extend it with insertion sort',
      '  push the run; while the run sizes are unbalanced: merge neighbours',
      'merge the remaining runs',
      'merge: copy the smaller front of both runs, left first on a tie',
    ],
  },
};

export const HYBRID_INTRO: Record<HybridSortId, string> = {
  'three-way-quick':
    'Goal: sort ascending even when many values are equal. Plain quick sort handles copies of the pivot again and again; three-way partitioning collects them in the middle once, and they are finished. Try the "few unique" input.',
  'dual-pivot':
    'Goal: sort ascending with two pivots at once. They split the range into three parts (smaller, between, larger), so the recursion is flatter and memory is read less often. Java uses it for arrays of numbers.',
  introsort: `Goal: sort ascending, fast on average AND safe in the worst case. Start with quick sort, use insertion sort for tiny ranges (here ≤ ${SMALL}, usually 16), and switch to heap sort if the recursion gets too deep. This is C++'s std::sort.`,
  timsort: `Goal: sort ascending by using order that is already there. Timsort finds ascending or descending "runs", makes each at least ${MIN_RUN} long (usually 32–64), and merges them like merge sort. Python and JavaScript use it. Try the "nearly sorted" input.`,
};

const label = (lo: number, hi: number) => (lo > hi ? '∅' : lo === hi ? `${lo}` : `${lo}–${hi}`);

/** Records a recursive call around `work`. */
function call(t: SortTracer, name: string, lo: number, hi: number, work: () => void): void {
  t.calls?.enter(`${name}(${lo}, ${hi})`, label(lo, hi));
  work();
  t.calls?.exit(lo >= hi ? 'base case' : `[${lo}..${hi}] sorted`);
}

/** Compares a[i] with a fixed value and records why it matters. */
function look(
  t: SortTracer,
  i: number,
  note: string,
  line: number,
  vars: Record<string, number>,
  extra: [number, VisualState][],
): void {
  t.comparisons++;
  t.mark(...extra, [i, 'compare']);
  t.snap(note, line, vars);
}

export function threeWayQuick(t: SortTracer, lo: number, hi: number): void {
  call(t, 'sort', lo, hi, () => {
    if (t.rec.truncated) return;
    if (lo >= hi) {
      if (lo === hi) t.sorted.add(lo);
      return;
    }
    const pivot = t.value(lo);
    let lt = lo;
    let i = lo + 1;
    let gt = hi;
    t.mark([lo, 'pivot']);
    t.snap(
      `Sort [${lo}..${hi}] around pivot ${pivot} (first element). Zones: smaller | equal | not seen yet | larger.`,
      1,
      { lo, hi, pivot },
    );
    while (i <= gt) {
      if (t.rec.truncated) return;
      const v = t.value(i);
      const zone: [number, VisualState][] = [];
      for (let x = lt; x < i; x++) zone.push([x, 'pivot']);
      for (let x = lo; x < lt; x++) zone.push([x, 'active']);
      const vars = { lo, hi, pivot, lt, i, gt };
      if (v < pivot) {
        look(t, i, `${v} < ${pivot}: it belongs in front of the equal zone.`, 3, vars, zone);
        t.swap(
          lt,
          i,
          3,
          vars,
          `Swap ${v} with the first equal element; both zones move right by one.`,
        );
        lt++;
        i++;
      } else if (v > pivot) {
        look(t, i, `${v} > ${pivot}: it belongs to the larger values at the end.`, 4, vars, zone);
        t.swap(
          i,
          gt,
          4,
          vars,
          `Swap ${v} to index ${gt}. The value that came back has not been checked, so i stays.`,
        );
        gt--;
      } else {
        look(
          t,
          i,
          `${v} = ${pivot}: another copy of the pivot, the equal zone simply grows.`,
          5,
          vars,
          zone,
        );
        i++;
      }
    }
    const equal: [number, VisualState][] = [];
    for (let x = lt; x <= gt; x++) {
      t.sorted.add(x);
      equal.push([x, 'found']);
    }
    t.mark(...equal);
    t.snap(
      gt > lt
        ? `All ${gt - lt + 1} copies of ${pivot} are at their final places [${lt}..${gt}] and never touched again.`
        : `${pivot} is at its final place ${lt}.`,
      6,
      { lt, gt },
    );
    threeWayQuick(t, lo, lt - 1);
    threeWayQuick(t, gt + 1, hi);
  });
}

export function dualPivotQuick(t: SortTracer, lo: number, hi: number): void {
  call(t, 'sort', lo, hi, () => {
    if (t.rec.truncated) return;
    if (lo >= hi) {
      if (lo === hi) t.sorted.add(lo);
      return;
    }
    if (t.greater(lo, hi, 1, { lo, hi }))
      t.swap(lo, hi, 1, { lo, hi }, 'Swap the two ends so that the left pivot is the smaller one.');
    const p = t.value(lo);
    const q = t.value(hi);
    const ends: [number, VisualState][] = [
      [lo, 'pivot'],
      [hi, 'pivot'],
    ];
    t.mark(...ends);
    t.snap(
      `Pivots of [${lo}..${hi}]: p = ${p} and q = ${q}. They split the rest into three parts.`,
      2,
      {
        lo,
        hi,
        p,
        q,
      },
    );
    let l = lo + 1;
    let g = hi - 1;
    let k = l;
    while (k <= g) {
      if (t.rec.truncated) return;
      const v = t.value(k);
      const vars = { p, q, l, k, g };
      if (v < p) {
        look(t, k, `${v} < p = ${p}: it goes to the left part.`, 4, vars, ends);
        t.swap(k, l, 4, vars, `Move ${v} to index ${l}, the end of the left part.`);
        l++;
        k++;
      } else if (v > q) {
        look(t, k, `${v} > q = ${q}: it goes to the right part.`, 5, vars, ends);
        t.swap(
          k,
          g,
          5,
          vars,
          `Move ${v} to index ${g}. The value that came back still has to be checked.`,
        );
        g--;
      } else {
        look(t, k, `${p} ≤ ${v} ≤ ${q}: it stays in the middle part.`, 6, vars, ends);
        k++;
      }
    }
    l--;
    g++;
    t.swap(lo, l, 7, { p, l }, `Put p = ${p} between the left and the middle part: index ${l}.`);
    t.swap(hi, g, 7, { q, g }, `Put q = ${q} between the middle and the right part: index ${g}.`);
    t.sorted.add(l);
    t.sorted.add(g);
    t.mark([l, 'found'], [g, 'found']);
    t.snap(
      `Both pivots are final. Sort the parts [${label(lo, l - 1)}], [${label(l + 1, g - 1)}] and [${label(g + 1, hi)}].`,
      8,
      {
        l,
        g,
      },
    );
    dualPivotQuick(t, lo, l - 1);
    dualPivotQuick(t, l + 1, g - 1);
    dualPivotQuick(t, g + 1, hi);
  });
}

function insertionRange(t: SortTracer, lo: number, hi: number, from: number, line: number): void {
  for (let i = from; i <= hi; i++)
    for (let j = i; j > lo && t.greater(j - 1, j, line, { lo, hi, i, j }); j--) {
      t.swap(j - 1, j, line, { lo, hi, i, j });
      if (t.rec.truncated) return;
    }
}

function heapRange(t: SortTracer, lo: number, hi: number): void {
  const n = hi - lo + 1;
  const sift = (root: number, size: number): void => {
    for (let i = root; ;) {
      let child = 2 * i + 1;
      if (child >= size || t.rec.truncated) return;
      if (child + 1 < size) {
        t.comparisons++;
        if (t.value(lo + child + 1) > t.value(lo + child)) child++;
      }
      t.comparisons++;
      if (t.value(lo + child) <= t.value(lo + i)) return;
      t.swap(
        lo + i,
        lo + child,
        3,
        { lo, hi },
        `Heap: the larger child ${t.value(lo + child)} moves above ${t.value(lo + i)}.`,
      );
      i = child;
    }
  };
  for (let i = (n >> 1) - 1; i >= 0; i--) sift(i, n);
  for (let end = n - 1; end > 0; end--) {
    if (t.rec.truncated) return;
    t.swap(
      lo,
      lo + end,
      3,
      { lo, hi, end: lo + end },
      `The largest value ${t.value(lo)} goes to index ${lo + end}.`,
    );
    t.sorted.add(lo + end);
    sift(0, end);
  }
  t.sorted.add(lo);
}

export function introsort(t: SortTracer): void {
  const limit = 2 * Math.floor(Math.log2(Math.max(2, t.n)));
  t.mark();
  t.snap(
    `n = ${t.n}, so allow a recursion depth of 2 · ⌊log2 ${t.n}⌋ = ${limit} before giving up on quick sort.`,
    0,
    {
      limit,
    },
  );
  const sort = (lo: number, hi: number, left: number): void =>
    call(t, 'sort', lo, hi, () => {
      if (t.rec.truncated || lo > hi) return;
      const range: [number, VisualState][] = [];
      for (let x = lo; x <= hi; x++) range.push([x, 'active']);
      if (hi - lo + 1 <= SMALL) {
        t.mark(...range);
        t.snap(
          `[${label(lo, hi)}] has at most ${SMALL} elements: insertion sort is the fastest choice here.`,
          2,
          {
            lo,
            hi,
            limit: left,
          },
        );
        insertionRange(t, lo, hi, lo + 1, 2);
        for (let x = lo; x <= hi; x++) t.sorted.add(x);
        return;
      }
      if (left === 0) {
        t.mark(...range);
        t.snap(
          `The depth limit is used up: the pivots were bad. Switch to heap sort for [${lo}..${hi}], which is never worse than O(n log n).`,
          3,
          {
            lo,
            hi,
            limit: left,
          },
        );
        heapRange(t, lo, hi);
        return;
      }
      const mid = (lo + hi) >> 1;
      const trio = [lo, mid, hi].sort((a, b) => t.value(a) - t.value(b));
      t.comparisons += 3;
      const m = trio[1];
      t.mark([lo, 'compare'], [mid, 'compare'], [hi, 'compare'], [m, 'pivot']);
      const pivot = t.value(m);
      t.snap(
        `Look at the first, middle and last value of [${lo}..${hi}]; their median ${pivot} becomes the pivot.`,
        4,
        {
          lo,
          hi,
          pivot,
          limit: left,
        },
      );
      t.swap(m, hi, 4, { pivot }, `Park the pivot ${pivot} at the end.`);
      let i = lo;
      for (let j = lo; j < hi; j++) {
        if (t.rec.truncated) return;
        const v = t.value(j);
        const less = v < pivot;
        look(
          t,
          j,
          `Is ${v} < ${pivot}? ${less ? 'Yes: move it to the left part.' : 'No: leave it.'}`,
          4,
          { lo, hi, pivot, i, j },
          [[hi, 'pivot']],
        );
        if (less) t.swap(i++, j, 4, { pivot, i, j });
      }
      t.swap(i, hi, 4, { pivot, p: i }, `Put the pivot ${pivot} at its final index ${i}.`);
      t.sorted.add(i);
      sort(lo, i - 1, left - 1);
      sort(i + 1, hi, left - 1);
    });
  sort(0, t.n - 1, limit);
}

interface Run {
  readonly lo: number;
  readonly len: number;
}

export function timsort(t: SortTracer): void {
  const n = t.n;
  const runs: Run[] = [];
  const paint = (lo: number, hi: number, state: VisualState): [number, VisualState][] =>
    Array.from({ length: hi - lo + 1 }, (_, i) => [lo + i, state]);

  const merge = (at: number): void => {
    const [a, b] = [runs[at], runs[at + 1]];
    let left = t.items.slice(a.lo, a.lo + a.len);
    let right = t.items.slice(b.lo, b.lo + b.len);
    const out: SortItem[] = [];
    const end = b.lo + b.len - 1;
    t.mark(...paint(a.lo, b.lo - 1, 'active'), ...paint(b.lo, end, 'frontier'));
    t.snap(`Merge the neighbouring runs [${label(a.lo, b.lo - 1)}] and [${label(b.lo, end)}].`, 6, {
      'run 1': a.len,
      'run 2': b.len,
    });
    const layout = () => {
      const all = [...out, ...left, ...right];
      t.items.splice(a.lo, all.length, ...all);
    };
    while (left.length && right.length && !t.rec.truncated) {
      const [x, y] = [left[0].value, right[0].value];
      const takeLeft = x <= y; // "≤" keeps equal values in their old order (stable)
      t.comparisons++;
      const k = a.lo + out.length;
      t.mark(...paint(a.lo, k - 1, 'found'), [k, 'compare'], [k + left.length, 'compare']);
      t.snap(
        `${x} ${takeLeft ? '≤' : '>'} ${y}: take ${takeLeft ? x : y} from the ${takeLeft ? 'left' : 'right'} run.`,
        6,
        {
          left: x,
          right: y,
        },
      );
      if (takeLeft) {
        out.push(left[0]);
        left = left.slice(1);
      } else {
        out.push(right[0]);
        right = right.slice(1);
      }
      t.writes++;
      layout();
    }
    t.writes += left.length + right.length;
    out.push(...left, ...right);
    left = right = [];
    // after a frame-limit stop the rest is unsorted; finish it so the result is right
    if (t.rec.truncated) out.sort((p, q) => p.value - q.value);
    layout();
    runs.splice(at, 2, { lo: a.lo, len: a.len + b.len });
    t.mark(...paint(a.lo, end, 'found'));
    t.snap(
      `One run is used up, so the rest of the other follows unchanged: [${label(a.lo, end)}] is one sorted run.`,
      6,
      {
        runs: runs.length,
      },
    );
  };

  for (let lo = 0; lo < n;) {
    let hi = lo;
    if (lo + 1 < n) {
      const down = t.greater(lo, lo + 1, 1, { lo });
      hi = lo + 1;
      while (hi + 1 < n) {
        t.comparisons++;
        const desc = t.value(hi) > t.value(hi + 1);
        if (desc !== down) break;
        hi++;
      }
      t.mark(...paint(lo, hi, 'active'));
      t.snap(
        `From index ${lo} the values already go ${down ? 'down' : 'up'} until index ${hi}: a natural run of ${hi - lo + 1}.`,
        1,
        {
          lo,
          length: hi - lo + 1,
        },
      );
      if (down) {
        for (let i = lo, j = hi; i < j; i++, j--)
          t.swap(
            i,
            j,
            2,
            { lo, hi },
            `The run goes down, so reverse it: swap ${t.value(i)} and ${t.value(j)}.`,
          );
      }
      const want = Math.min(n - 1, lo + MIN_RUN - 1);
      if (hi < want) {
        t.mark(...paint(lo, want, 'active'));
        t.snap(
          `The run is shorter than ${MIN_RUN}: extend it to [${label(lo, want)}] with insertion sort.`,
          3,
          {
            lo,
            minRun: MIN_RUN,
          },
        );
        insertionRange(t, lo, want, hi + 1, 3);
        hi = want;
      }
    }
    runs.push({ lo, len: hi - lo + 1 });
    t.mark(...paint(lo, hi, 'found'));
    t.snap(
      `Run [${label(lo, hi)}] is ready. Run lengths on the stack: ${runs.map((r) => r.len).join(', ')}.`,
      4,
      {
        runs: runs.length,
      },
    );
    while (runs.length > 1) {
      const k = runs.length;
      const [z, y, x] = [runs[k - 1].len, runs[k - 2].len, runs[k - 3]?.len];
      if (x !== undefined && x <= y + z) merge(x < z ? k - 3 : k - 2);
      else if (y <= z) merge(k - 2);
      else break;
    }
    lo = hi + 1;
  }
  while (runs.length > 1) {
    const k = runs.length;
    merge(k > 2 && runs[k - 3].len < runs[k - 1].len ? k - 3 : k - 2);
  }
}
