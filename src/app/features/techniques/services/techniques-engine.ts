import { Injectable } from '@angular/core';
import { AlgorithmInfo, Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { BarDatum } from '../../../ui/bar-chart/bar-chart';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { TechChip, TechInput, TechRow, TechState, TechniqueMode } from '../models/techniques';

type Vars = Record<string, VarValue>;
type Marks = ReadonlyMap<number, VisualState>;

const INFO: Record<TechniqueMode, AlgorithmInfo> = {
  'pair-sum': {
    id: 'pair-sum',
    name: 'Two pointers – pair sum',
    pseudocode: [
      'l ← 0; r ← n − 1',
      'while l < r',
      '  s ← a[l] + a[r]',
      '  if s = target: return (l, r)',
      '  if s < target: l ← l + 1   ▸ need a bigger sum',
      '  else: r ← r − 1           ▸ need a smaller sum',
      'return "no pair"',
    ],
  },
  water: {
    id: 'water',
    name: 'Two pointers – container with most water',
    pseudocode: [
      'l ← 0; r ← n − 1; best ← 0',
      'while l < r',
      '  area ← min(h[l], h[r]) · (r − l)',
      '  best ← max(best, area)',
      '  move the shorter wall inward',
      'return best',
    ],
  },
  fixed: {
    id: 'fixed',
    name: 'Sliding window – fixed size k',
    pseudocode: [
      'sum ← a[0] + … + a[k − 1]; best ← sum',
      'for i ← k to n − 1',
      '  sum ← sum + a[i] − a[i − k]   ▸ add new, drop old',
      '  best ← max(best, sum)',
      'return best',
    ],
  },
  'longest-unique': {
    id: 'longest-unique',
    name: 'Sliding window – longest substring without repeats',
    pseudocode: [
      'left ← 0; best ← 0; last ← {}',
      'for right ← 0 to n − 1',
      '  c ← s[right]',
      '  if last[c] ≥ left: left ← last[c] + 1   ▸ jump past the repeat',
      '  last[c] ← right',
      '  best ← max(best, right − left + 1)',
      'return best',
    ],
  },
  'range-sum': {
    id: 'range-sum',
    name: 'Prefix sums',
    pseudocode: [
      'P[0] ← 0',
      'for i ← 1 to n: P[i] ← P[i − 1] + a[i − 1]',
      'query(l, r):',
      '  return P[r + 1] − P[l]',
    ],
  },
  'max-subarray': {
    id: 'max-subarray',
    name: "Kadane's algorithm",
    pseudocode: [
      'cur ← 0; best ← −∞',
      'for each x in a',
      '  cur ← max(x, cur + x)   ▸ extend the run or start fresh',
      '  best ← max(best, cur)',
      'return best',
    ],
  },
  'three-way': {
    id: 'three-way',
    name: 'Dutch national flag',
    pseudocode: [
      'low ← 0; mid ← 0; high ← n − 1',
      'while mid ≤ high',
      '  if a[mid] = 0: swap(a[low], a[mid]); low++; mid++',
      '  else if a[mid] = 1: mid++',
      '  else: swap(a[mid], a[high]); high−−',
    ],
  },
  'next-greater': {
    id: 'next-greater',
    name: 'Monotonic stack – next greater element',
    pseudocode: [
      'stack ← empty; res[0..n − 1] ← −1',
      'for i ← 0 to n − 1',
      '  while stack not empty and a[top] < a[i]',
      '    res[top] ← a[i]; pop   ▸ a[i] answers top',
      '  push i',
      'whatever stays on the stack keeps −1',
    ],
  },
  histogram: {
    id: 'histogram',
    name: 'Monotonic stack – largest rectangle',
    pseudocode: [
      'stack ← empty; best ← 0; h[n] ← 0 (sentinel)',
      'for i ← 0 to n',
      '  while stack not empty and h[i] < h[top]',
      '    height ← h[pop]; width ← (stack empty) ? i : i − top − 1',
      '    best ← max(best, height · width)',
      '  push i',
      'return best',
    ],
  },
};

const cell = (
  id: number | string,
  value: string | number,
  state?: VisualState,
  caption?: string,
): CellDatum => ({
  id,
  value,
  state,
  caption,
});

const row = (
  values: readonly (string | number)[],
  marks: Marks = new Map(),
  prefix = 'c',
): CellDatum[] => values.map((v, i) => cell(`${prefix}${i}`, v, marks.get(i) ?? 'default'));

/** Pure frame generators for the array-technique patterns. */
@Injectable({ providedIn: 'root' })
export class TechniquesEngine {
  info(mode: TechniqueMode): AlgorithmInfo {
    return INFO[mode];
  }

  generate(mode: TechniqueMode, input: TechInput): Frame<TechState>[] {
    switch (mode) {
      case 'pair-sum':
        return this.pairSum(input.numbers, input.param);
      case 'water':
        return this.water(input.numbers);
      case 'fixed':
        return this.fixedWindow(input.numbers, input.param);
      case 'longest-unique':
        return this.longestUnique(input.text);
      case 'range-sum':
        return this.prefixSums(input.numbers, input.queries);
      case 'max-subarray':
        return this.kadane(input.numbers);
      case 'three-way':
        return this.dutchFlag(input.numbers);
      case 'next-greater':
        return this.nextGreater(input.numbers);
      case 'histogram':
        return this.histogram(input.numbers);
    }
  }

  // ── two pointers ────────────────────────────────────────────────

  private pairSum(a: readonly number[], target: number): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    const snap = (
      marks: Marks,
      ptrs: CellPointer[],
      chips: TechChip[],
      note: string,
      line: number,
      vars: Vars,
    ) =>
      rec.add({
        state: { rows: [{ label: 'a (sorted)', cells: row(a, marks), pointers: ptrs }], chips },
        note,
        line,
        vars,
      });
    let l = 0;
    let r = a.length - 1;
    snap(
      new Map(),
      [],
      [{ label: 'target', value: String(target) }],
      `Goal: find two numbers that add up to ${target}. Because the array is sorted, start with the smallest (left) and largest (right) and move the pointers towards each other.`,
      -1,
      { target, n: a.length },
    );
    let steps = 0;
    while (l < r) {
      steps++;
      const s = a[l] + a[r];
      const ptrs: CellPointer[] = [
        { index: l, label: 'l', tone: 'active' },
        { index: r, label: 'r', tone: 'pivot' },
      ];
      const marks = new Map<number, VisualState>([
        [l, 'compare'],
        [r, 'compare'],
      ]);
      for (let i = 0; i < a.length; i++) if (i < l || i > r) marks.set(i, 'muted');
      snap(
        marks,
        ptrs,
        [
          { label: 'target', value: String(target) },
          { label: 'sum', value: String(s) },
        ],
        `a[${l}] + a[${r}] = ${a[l]} + ${a[r]} = ${s}.`,
        2,
        {
          l,
          r,
          sum: `${a[l]} + ${a[r]} = ${s}`,
          target,
        },
      );
      if (s === target) {
        snap(
          new Map([
            [l, 'found'],
            [r, 'found'],
          ]),
          ptrs,
          [{ label: 'pair', value: `${a[l]} + ${a[r]} = ${target}` }],
          `${s} = ${target} – found the pair (${a[l]}, ${a[r]}) at indices ${l} and ${r} after ${steps} step${steps === 1 ? '' : 's'}, instead of checking all ${(a.length * (a.length - 1)) / 2} pairs.`,
          3,
          { l, r, steps },
        );
        return rec.frames();
      }
      if (s < target) {
        l++;
        snap(
          marks,
          ptrs,
          [{ label: 'sum', value: String(s) }],
          `${s} < ${target}: the sum is too small. Moving r left would only make it smaller, so move l right to a bigger number → l = ${l}.`,
          4,
          { l, r },
        );
      } else {
        r--;
        snap(
          marks,
          ptrs,
          [{ label: 'sum', value: String(s) }],
          `${s} > ${target}: the sum is too big. Moving l right would only make it bigger, so move r left to a smaller number → r = ${r}.`,
          5,
          { l, r },
        );
      }
    }
    snap(
      new Map(),
      [],
      [{ label: 'result', value: 'no pair' }],
      `The pointers met: no two numbers add up to ${target}. Only ${steps} sums were checked.`,
      6,
      { steps },
    );
    return rec.frames();
  }

  private water(h: readonly number[]): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    let best = 0;
    let bestPair: [number, number] | null = null;
    const bars = (l: number, r: number, done = false): BarDatum[] =>
      h.map((v, i) => {
        let state: VisualState = 'default';
        if (i > l && i < r) state = 'frontier';
        if (i === l || i === r) state = 'active';
        if (i < l || i > r) state = 'muted';
        if (done && bestPair && (i === bestPair[0] || i === bestPair[1])) state = 'found';
        return { id: i, value: v, state };
      });
    const chips = (extra: TechChip[] = []) => [
      { label: 'best area', value: String(best) },
      ...extra,
    ];
    let l = 0;
    let r = h.length - 1;
    rec.add({
      state: { rows: [], bars: bars(l, r), chips: chips() },
      note: 'Goal: pick two walls that hold the most water. Water level = the SHORTER wall, width = the distance between them. Start with the widest pair (both ends).',
      line: -1,
      vars: { n: h.length },
    });
    while (l < r) {
      const height = Math.min(h[l], h[r]);
      const width = r - l;
      const area = height * width;
      const improved = area > best;
      if (improved) {
        best = area;
        bestPair = [l, r];
      }
      rec.add({
        state: {
          rows: [],
          bars: bars(l, r),
          chips: chips([{ label: 'area', value: String(area) }]),
        },
        note: `Walls l = ${l} (h ${h[l]}) and r = ${r} (h ${h[r]}): area = min(${h[l]}, ${h[r]}) · (${r} − ${l}) = ${height} · ${width} = ${area}${improved ? ' – new best!' : ` (best stays ${best})`}.`,
        line: improved ? 3 : 2,
        vars: { l, r, area: `${height} · ${width} = ${area}`, best },
      });
      if (h[l] <= h[r]) {
        rec.add({
          state: { rows: [], bars: bars(l, r), chips: chips() },
          note: `The left wall (${h[l]}) is the shorter one. Keeping it while moving r inward can never help (width shrinks, height stays capped at ${h[l]}), so move l right.`,
          line: 4,
          vars: { l: l + 1, r, best },
        });
        l++;
      } else {
        rec.add({
          state: { rows: [], bars: bars(l, r), chips: chips() },
          note: `The right wall (${h[r]}) is the shorter one – it limits every container that uses it, so move r left.`,
          line: 4,
          vars: { l, r: r - 1, best },
        });
        r--;
      }
    }
    rec.add({
      state: {
        rows: [],
        bars: bars(-1, h.length, true),
        chips: chips(
          bestPair ? [{ label: 'walls', value: `${bestPair[0]} & ${bestPair[1]}` }] : [],
        ),
      },
      note: bestPair
        ? `Done: the best container uses walls ${bestPair[0]} and ${bestPair[1]} and holds ${best} units – found in one pass (O(n)) instead of trying all pairs (O(n²)).`
        : 'Done: fewer than two walls, so no water can be held.',
      line: 5,
      vars: { best },
    });
    return rec.frames();
  }

  // ── sliding window ──────────────────────────────────────────────

  private fixedWindow(a: readonly number[], kIn: number): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    const n = a.length;
    const k = Math.max(1, Math.min(kIn, n));
    const window = (start: number, extra: [number, VisualState][] = [], found = false): Marks => {
      const m = new Map<number, VisualState>();
      for (let i = start; i < start + k; i++) m.set(i, found ? 'found' : 'active');
      for (const [i, s] of extra) m.set(i, s);
      return m;
    };
    const ptrs = (start: number): CellPointer[] => [
      { index: start, label: 'start', tone: 'active' },
      { index: start + k - 1, label: 'end', tone: 'pivot' },
    ];
    const add = (
      marks: Marks,
      start: number,
      chips: TechChip[],
      note: string,
      line: number,
      vars: Vars,
    ) =>
      rec.add({
        state: { rows: [{ label: 'a', cells: row(a, marks), pointers: ptrs(start) }], chips },
        note,
        line,
        vars,
      });

    let sum = a.slice(0, k).reduce((x, y) => x + y, 0);
    let best = sum;
    let bestStart = 0;
    add(
      window(0),
      0,
      [
        { label: 'k', value: String(k) },
        { label: 'sum', value: String(sum) },
      ],
      `Goal: the largest sum of ${k} consecutive numbers. Instead of re-adding ${k} numbers for every position, keep a running "window" sum. First window: ${a.slice(0, k).join(' + ')} = ${sum}.`,
      0,
      { k, sum, best },
    );
    for (let i = k; i < n; i++) {
      const start = i - k + 1;
      const old = a[i - k];
      const before = sum;
      sum = sum + a[i] - old;
      add(
        window(start, [
          [i, 'new'],
          [i - k, 'removed'],
        ]),
        start,
        [
          { label: 'sum', value: String(sum) },
          { label: 'best', value: String(best) },
        ],
        `Slide right: add the entering ${a[i]} and drop the leaving ${old}: sum = ${before} + ${a[i]} − ${old} = ${sum}. Only 2 operations instead of ${k}.`,
        2,
        { i, sum: `${before} + ${a[i]} − ${old} = ${sum}`, best },
      );
      if (sum > best) {
        best = sum;
        bestStart = start;
        add(
          window(start),
          start,
          [{ label: 'best', value: String(best) }],
          `${sum} beats the previous best – best = ${best} (window starting at ${start}).`,
          3,
          { sum, best },
        );
      }
    }
    add(
      window(bestStart, [], true),
      bestStart,
      [
        { label: 'best', value: String(best) },
        { label: 'window', value: `[${bestStart}..${bestStart + k - 1}]` },
      ],
      `Done: the best window is a[${bestStart}..${bestStart + k - 1}] = ${a.slice(bestStart, bestStart + k).join(' + ')} = ${best}. Time O(n) instead of O(n·k).`,
      4,
      { best },
    );
    return rec.frames();
  }

  private longestUnique(s: string): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    const chars = [...s];
    const n = chars.length;
    const last = new Map<string, number>();
    let left = 0;
    let best = 0;
    let bestLeft = 0;
    const lastRow = (): TechRow => ({
      label: 'last seen at',
      cells: [...last.entries()].map(([c, i]) =>
        cell(`m-${c}`, `${c}:${i}`, i >= left ? 'visited' : 'muted'),
      ),
    });
    const add = (
      right: number,
      extra: [number, VisualState][],
      note: string,
      line: number,
      vars: Vars,
      done = false,
    ) => {
      const m = new Map<number, VisualState>();
      const lo = done ? bestLeft : left;
      const hi = done ? bestLeft + best - 1 : right;
      for (let i = 0; i < n; i++) if (i >= lo && i <= hi) m.set(i, done ? 'found' : 'active');
      for (const [i, st] of extra) m.set(i, st);
      rec.add({
        state: {
          rows: [
            {
              label: 'text',
              cells: row(chars, m),
              pointers:
                done || right < 0
                  ? []
                  : [
                      { index: left, label: 'left', tone: 'active' },
                      { index: right, label: 'right', tone: 'pivot' },
                    ],
            },
            lastRow(),
          ],
          chips: [
            { label: 'best', value: String(best) },
            {
              label: 'window',
              value: done
                ? `"${chars.slice(bestLeft, bestLeft + best).join('')}"`
                : `"${chars.slice(left, Math.max(left, right + 1)).join('')}"`,
            },
          ],
        },
        note,
        line,
        vars,
      });
    };
    add(
      -1,
      [],
      `Goal: the longest stretch of "${s}" with no repeated character. Grow the window to the right; when a character repeats inside it, jump the left edge past the earlier copy.`,
      0,
      { n },
    );
    for (let right = 0; right < n; right++) {
      const c = chars[right];
      const prev = last.get(c);
      if (prev !== undefined && prev >= left) {
        add(
          right,
          [
            [prev, 'removed'],
            [right, 'compare'],
          ],
          `'${c}' is already in the window (at index ${prev}). The window may not contain it twice, so move left to ${prev} + 1 = ${prev + 1}.`,
          3,
          {
            right,
            c,
            'last[c]': prev,
            left: `${prev} + 1 = ${prev + 1}`,
          },
        );
        left = prev + 1;
      }
      last.set(c, right);
      const len = right - left + 1;
      const improved = len > best;
      if (improved) {
        best = len;
        bestLeft = left;
      }
      add(
        right,
        [[right, 'new']],
        `Add '${c}' at index ${right}: window [${left}..${right}] = "${chars.slice(left, right + 1).join('')}" has length ${right} − ${left} + 1 = ${len}${improved ? ' – new best!' : ''}.`,
        improved ? 5 : 4,
        { left, right, len, best },
      );
    }
    add(
      n - 1,
      [],
      n
        ? `Done: the longest substring without repeats is "${chars.slice(bestLeft, bestLeft + best).join('')}" (length ${best}). Each character entered and left the window at most once → O(n).`
        : 'The text is empty – the answer is 0.',
      6,
      { best },
      true,
    );
    return rec.frames();
  }

  // ── prefix sums ─────────────────────────────────────────────────

  private prefixSums(
    a: readonly number[],
    queries: readonly (readonly [number, number])[],
  ): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    const n = a.length;
    const P: (number | string)[] = Array.from({ length: n + 1 }, () => '·');
    P[0] = 0;
    const add = (
      am: Marks,
      pm: Marks,
      ap: CellPointer[],
      pp: CellPointer[],
      chips: TechChip[],
      note: string,
      line: number,
      vars: Vars,
    ) =>
      rec.add({
        state: {
          rows: [
            { label: 'a', cells: row(a, am, 'a'), pointers: ap },
            {
              label: 'P (prefix sums)',
              cells: P.map((v, i) =>
                cell(`p${i}`, v, pm.get(i) ?? (v === '·' ? 'muted' : 'default'), `P${i}`),
              ),
              pointers: pp,
            },
          ],
          chips,
        },
        note,
        line,
        vars,
      });
    add(
      new Map(),
      new Map([[0, 'active']]),
      [],
      [],
      [],
      `Goal: answer "sum of a[l..r]" instantly. Build P where P[i] = sum of the first i numbers. P[0] = 0 (the sum of nothing).`,
      0,
      { n },
    );
    for (let i = 1; i <= n; i++) {
      const prev = P[i - 1] as number;
      P[i] = prev + a[i - 1];
      add(
        new Map([[i - 1, 'compare']]),
        new Map([
          [i - 1, 'visited'],
          [i, 'new'],
        ]),
        [],
        [],
        [],
        `P[${i}] = P[${i - 1}] + a[${i - 1}] = ${prev} + ${a[i - 1]} = ${P[i]}.`,
        1,
        { i, 'P[i]': `${prev} + ${a[i - 1]} = ${P[i]}` },
      );
    }
    const answers: string[] = [];
    for (const [l, r] of queries) {
      const sum = (P[r + 1] as number) - (P[l] as number);
      const am = new Map<number, VisualState>();
      for (let i = l; i <= r; i++) am.set(i, 'found');
      answers.push(`[${l}..${r}] = ${sum}`);
      add(
        am,
        new Map([
          [r + 1, 'active'],
          [l, 'pivot'],
        ]),
        [
          { index: l, label: 'l', tone: 'active' },
          { index: r, label: 'r', tone: 'pivot' },
        ],
        [
          { index: l, label: 'P[l]', tone: 'pivot' },
          { index: r + 1, label: 'P[r+1]', tone: 'active' },
        ],
        [{ label: 'answers', value: answers.join(' · ') }],
        `sum(a[${l}..${r}]) = P[${r + 1}] − P[${l}] = ${P[r + 1]} − ${P[l]} = ${sum}. P[${r + 1}] counts the first ${r + 1} numbers; subtracting the first ${l} leaves exactly a[${l}..${r}] – one subtraction, no loop.`,
        3,
        { l, r, sum: `${P[r + 1]} − ${P[l]} = ${sum}` },
      );
    }
    add(
      new Map(),
      new Map(),
      [],
      [],
      [{ label: 'answers', value: answers.join(' · ') || '—' }],
      `Done: building P took O(n) once; each of the ${queries.length} quer${queries.length === 1 ? 'y' : 'ies'} then took O(1).`,
      2,
      { queries: queries.length },
    );
    return rec.frames();
  }

  // ── Kadane ──────────────────────────────────────────────────────

  private kadane(a: readonly number[]): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    let cur = 0;
    let best = -Infinity;
    let curStart = 0;
    let bestRange: [number, number] = [0, 0];
    const add = (i: number, note: string, line: number, vars: Vars, done = false) => {
      const m = new Map<number, VisualState>();
      if (done) {
        for (let k = bestRange[0]; k <= bestRange[1]; k++) m.set(k, 'found');
      } else if (i >= 0) {
        for (let k = curStart; k <= i; k++) m.set(k, 'active');
        m.set(i, 'compare');
      }
      rec.add({
        state: {
          rows: [
            {
              label: 'a',
              cells: row(a, m),
              pointers: !done && i >= 0 ? [{ index: i, label: 'i', tone: 'compare' }] : [],
            },
          ],
          bars: a.map((v, k) => ({
            id: k,
            value: v,
            state: m.get(k) ?? (v < 0 ? 'removed' : 'default'),
          })),
          chips: [
            { label: 'cur', value: i < 0 ? '0' : String(cur) },
            { label: 'best', value: best === -Infinity ? '−∞' : String(best) },
          ],
        },
        note,
        line,
        vars,
      });
    };
    add(
      -1,
      'Goal: the contiguous run with the largest sum. Walk once, keeping cur (best sum of a run ending HERE) and best (best seen anywhere).',
      0,
      {
        cur: 0,
        best: '−∞',
      },
    );
    a.forEach((x, i) => {
      const extend = cur + x;
      const fresh = x > extend;
      const before = cur;
      cur = fresh ? x : extend;
      if (fresh) curStart = i;
      add(
        i,
        fresh
          ? `x = ${x}: starting fresh (${x}) beats extending (${before} + ${x} = ${extend}) – the previous run only drags us down, so cur = ${x}.`
          : `x = ${x}: extending (${before} + ${x} = ${extend}) is at least as good as starting fresh (${x}), so cur = ${extend}.`,
        2,
        { i, x, cur: `max(${x}, ${before} + ${x}) = ${cur}` },
      );
      if (cur > best) {
        best = cur;
        bestRange = [curStart, i];
        add(i, `cur = ${cur} is the best so far → best = ${best} (indices ${curStart}..${i}).`, 3, {
          cur,
          best,
        });
      }
    });
    add(
      -1,
      a.length
        ? `Done: the maximum subarray is a[${bestRange[0]}..${bestRange[1]}] = [${a.slice(bestRange[0], bestRange[1] + 1).join(', ')}] with sum ${best}. One pass, O(n).`
        : 'The array is empty.',
      4,
      { best: best === -Infinity ? '−∞' : best },
      true,
    );
    return rec.frames();
  }

  // ── Dutch national flag ─────────────────────────────────────────

  private dutchFlag(input: readonly number[]): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    const items = input.map((value, id) => ({ id, value }));
    let low = 0;
    let mid = 0;
    let high = items.length - 1;
    const tone = (v: number): VisualState => (v === 0 ? 'swap' : v === 1 ? 'path' : 'visited');
    const add = (
      hot: [number, VisualState][],
      note: string,
      line: number,
      vars: Vars,
      done = false,
    ) => {
      const m = new Map(hot);
      rec.add({
        state: {
          rows: [
            {
              label: 'a',
              cells: items.map((it, i) =>
                cell(
                  it.id,
                  it.value,
                  m.get(i) ?? (done || i < mid || i > high ? tone(it.value) : 'default'),
                ),
              ),
              pointers: done
                ? []
                : [
                    { index: Math.min(low, items.length - 1), label: 'low', tone: 'swap' },
                    {
                      index: Math.min(mid, items.length - 1),
                      label: 'mid',
                      tone: 'compare',
                      above: true,
                    },
                    { index: Math.max(0, high), label: 'high', tone: 'visited' },
                  ],
            },
          ],
          chips: [
            { label: '0s', value: `[0..${low - 1}]` },
            { label: '1s', value: `[${low}..${mid - 1}]` },
            { label: 'unknown', value: `[${mid}..${high}]` },
            { label: '2s', value: `[${high + 1}..${items.length - 1}]` },
          ],
        },
        note,
        line,
        vars,
      });
    };
    const swap = (i: number, j: number) => ([items[i], items[j]] = [items[j], items[i]]);
    add(
      [],
      'Goal: group all 0s, then 1s, then 2s in ONE pass. Three pointers split the array: [0..low) are 0s, [low..mid) are 1s, [mid..high] is still unknown, (high..end] are 2s.',
      0,
      { low, mid, high },
    );
    while (mid <= high && !rec.truncated) {
      const v = items[mid].value;
      add([[mid, 'compare']], `Look at a[mid] = a[${mid}] = ${v}.`, 1, {
        low,
        mid,
        high,
        'a[mid]': v,
      });
      if (v === 0) {
        swap(low, mid);
        add(
          [
            [low, 'swap'],
            [mid, 'swap'],
          ],
          `It's a 0 → swap it into the 0-zone at low = ${low}, then grow both zones: low = ${low + 1}, mid = ${mid + 1}.`,
          2,
          { low: low + 1, mid: mid + 1, high },
        );
        low++;
        mid++;
      } else if (v === 1) {
        add(
          [[mid, 'path']],
          `It's a 1 → it already belongs between the zones; just advance mid to ${mid + 1}.`,
          3,
          { low, mid: mid + 1, high },
        );
        mid++;
      } else {
        swap(mid, high);
        add(
          [
            [mid, 'swap'],
            [high, 'swap'],
          ],
          `It's a 2 → swap it to the end (high = ${high}) and shrink high to ${high - 1}. Don't advance mid: the value that came back is still unknown.`,
          4,
          { low, mid, high: high - 1 },
        );
        high--;
      }
    }
    add(
      [],
      `Done: ${input.filter((x) => x === 0).length} zeros, ${input.filter((x) => x === 1).length} ones and ${input.filter((x) => x === 2).length} twos grouped in a single pass with O(1) extra space.`,
      1,
      { low, mid, high },
      true,
    );
    return rec.frames();
  }

  // ── monotonic stack ─────────────────────────────────────────────

  private nextGreater(a: readonly number[]): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    const n = a.length;
    const res: (number | string)[] = Array.from({ length: n }, () => '?');
    const stack: number[] = [];
    const add = (
      marks: [number, VisualState][],
      i: number,
      note: string,
      line: number,
      vars: Vars,
    ) => {
      const m = new Map(marks);
      rec.add({
        state: {
          rows: [
            {
              label: 'a',
              cells: row(a, m, 'a'),
              pointers: i >= 0 && i < n ? [{ index: i, label: 'i', tone: 'compare' }] : [],
            },
            {
              label: 'next greater',
              cells: res.map((v, k) =>
                cell(
                  `r${k}`,
                  v,
                  v === '?'
                    ? 'muted'
                    : v === -1
                      ? 'removed'
                      : m.get(k) === 'found'
                        ? 'found'
                        : 'sorted',
                ),
              ),
            },
            {
              label: 'stack (bottom → top, values decreasing)',
              cells: stack.length
                ? stack.map((idx, k) =>
                    cell(
                      `s${idx}`,
                      a[idx],
                      k === stack.length - 1 ? 'active' : 'visited',
                      `#${idx}`,
                    ),
                  )
                : [cell('empty', '∅', 'muted', 'empty')],
            },
          ],
          chips: [{ label: 'stack size', value: String(stack.length) }],
        },
        note,
        line,
        vars,
      });
    };
    add(
      [],
      -1,
      'Goal: for every number, the first bigger number to its RIGHT. Keep a stack of indices still waiting for their answer; their values decrease from bottom to top.',
      0,
      { n },
    );
    for (let i = 0; i < n && !rec.truncated; i++) {
      add(
        [[i, 'compare']],
        i,
        `Next: a[${i}] = ${a[i]}. Can it answer anyone waiting on the stack?`,
        1,
        { i, 'a[i]': a[i] },
      );
      while (stack.length && a[stack[stack.length - 1]] < a[i]) {
        const top = stack.pop()!;
        res[top] = a[i];
        add(
          [
            [i, 'compare'],
            [top, 'found'],
          ],
          i,
          `a[top] = a[${top}] = ${a[top]} < ${a[i]} → ${a[i]} is the next greater element of ${a[top]}. Record it and pop.`,
          3,
          {
            i,
            top,
            [`res[${top}]`]: a[i],
          },
        );
      }
      stack.push(i);
      add(
        [[i, 'active']],
        i,
        `Push index ${i} (${a[i]}) – it now waits for something bigger. The stack stays decreasing.`,
        4,
        { i, stack: stack.map((k) => a[k]).join(' > ') },
      );
    }
    for (const idx of stack) res[idx] = -1;
    add(
      [],
      -1,
      `Done: ${stack.length} number${stack.length === 1 ? '' : 's'} left on the stack have nothing bigger to their right → −1. Every index was pushed and popped at most once: O(n).`,
      5,
      {
        result: res.join(', '),
      },
    );
    return rec.frames();
  }

  private histogram(h: readonly number[]): Frame<TechState>[] {
    const rec = new FrameRecorder<TechState>();
    const n = h.length;
    const stack: number[] = [];
    let best = 0;
    let bestRange: [number, number, number] | null = null; // left, right, height
    const add = (
      marks: Map<number, VisualState>,
      i: number,
      note: string,
      line: number,
      vars: Vars,
    ) =>
      rec.add({
        state: {
          rows: [
            {
              label: 'stack of indices (heights increasing)',
              cells: stack.length
                ? stack.map((idx, k) =>
                    cell(
                      `s${idx}`,
                      h[idx],
                      k === stack.length - 1 ? 'active' : 'visited',
                      `#${idx}`,
                    ),
                  )
                : [cell('empty', '∅', 'muted', 'empty')],
            },
          ],
          bars: h.map((v, k) => ({
            id: k,
            value: v,
            state: marks.get(k) ?? (k === i ? 'compare' : 'default'),
          })),
          chips: [
            { label: 'best area', value: String(best) },
            ...(bestRange
              ? [
                  {
                    label: 'best',
                    value: `h ${bestRange[2]} × w ${bestRange[1] - bestRange[0] + 1}`,
                  },
                ]
              : []),
          ],
        },
        note,
        line,
        vars,
      });
    add(
      new Map(),
      -1,
      'Goal: the largest rectangle that fits under the bars. Keep a stack of bars with increasing heights; when a shorter bar arrives, the taller bars on the stack can extend no further right – measure them.',
      0,
      { n },
    );
    for (let i = 0; i <= n && !rec.truncated; i++) {
      const cur = i === n ? 0 : h[i];
      if (i === n)
        add(
          new Map(),
          -1,
          'Reached the end: pretend a bar of height 0 arrives so every bar left on the stack gets measured.',
          1,
          { i, 'h[i]': 0 },
        );
      while (stack.length && cur < h[stack[stack.length - 1]]) {
        const top = stack.pop()!;
        const height = h[top];
        const left = stack.length ? stack[stack.length - 1] + 1 : 0;
        const width = stack.length ? i - stack[stack.length - 1] - 1 : i;
        const area = height * width;
        const improved = area > best;
        if (improved) {
          best = area;
          bestRange = [left, i - 1, height];
        }
        const m = new Map<number, VisualState>();
        for (let k = left; k < i; k++) m.set(k, 'found');
        m.set(top, 'pivot');
        add(
          m,
          i,
          `${i === n ? 'End' : `h[${i}] = ${cur}`} < h[${top}] = ${height}: bar ${top} cannot extend past ${i}. Its rectangle spans indices ${left}..${i - 1}: area = ${height} · ${width} = ${area}${improved ? ' – new best!' : ''}.`,
          improved ? 4 : 3,
          {
            top,
            height,
            width: stack.length ? `${i} − ${stack[stack.length - 1]} − 1 = ${width}` : `${i}`,
            area,
            best,
          },
        );
      }
      if (i < n) {
        stack.push(i);
        add(
          new Map([[i, 'active']]),
          i,
          `Push bar ${i} (height ${h[i]}). Heights on the stack stay increasing.`,
          5,
          { i, stack: stack.map((k) => h[k]).join(' < ') },
        );
      }
    }
    const m = new Map<number, VisualState>();
    if (bestRange) for (let k = bestRange[0]; k <= bestRange[1]; k++) m.set(k, 'found');
    add(
      m,
      -1,
      bestRange
        ? `Done: the largest rectangle has height ${bestRange[2]} over bars ${bestRange[0]}..${bestRange[1]} → area ${best}. Each bar was pushed and popped once: O(n).`
        : 'Done: all bars are 0, so the largest rectangle has area 0.',
      6,
      { best },
    );
    return rec.frames();
  }
}
