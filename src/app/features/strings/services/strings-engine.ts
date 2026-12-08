import { Injectable } from '@angular/core';
import { AlgorithmInfo, Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { AuxRow, Chip, StringAlgorithmId, StringState } from '../models/strings';

type Vars = Record<string, VarValue>;
type Marks = Map<number, VisualState>;

const INFO: Record<StringAlgorithmId, AlgorithmInfo> = {
  naive: {
    id: 'naive',
    name: 'Naive Pattern Matching',
    pseudocode: [
      'for s ← 0 to n − m              ▸ every possible shift',
      '  j ← 0',
      '  while j < m and T[s + j] = P[j]: j ← j + 1',
      '  if j = m: report match at s',
      '  else: mismatch → slide the pattern by 1',
    ],
  },
  kmp: {
    id: 'kmp',
    name: 'Knuth–Morris–Pratt',
    pseudocode: [
      'lps[0] ← 0; len ← 0; i ← 1        ▸ build the failure table',
      'while i < m',
      '  if P[i] = P[len]: len ← len + 1; lps[i] ← len; i ← i + 1',
      '  else if len > 0: len ← lps[len − 1]',
      '  else: lps[i] ← 0; i ← i + 1',
      'i ← 0; j ← 0                       ▸ search the text',
      'while i < n',
      '  if T[i] = P[j]: i ← i + 1; j ← j + 1',
      '    if j = m: report match at i − m; j ← lps[j − 1]',
      '  else if j > 0: j ← lps[j − 1]    ▸ fall back, i stays',
      '  else: i ← i + 1',
    ],
  },
  'rabin-karp': {
    id: 'rabin-karp',
    name: 'Rabin-Karp',
    pseudocode: [
      'h ← d^(m−1) mod q                  ▸ weight of the leading char',
      'p ← hash(P); t ← hash(T[0..m−1])',
      'for s ← 0 to n − m',
      '  if p = t',
      '    compare characters → match or spurious hit',
      '  if s < n − m: t ← (d·(t − T[s]·h) + T[s+m]) mod q',
    ],
  },
  'boyer-moore': {
    id: 'boyer-moore',
    name: 'Boyer-Moore (bad character)',
    pseudocode: [
      'last[c] ← last index of c in P (−1 if absent)',
      's ← 0',
      'while s ≤ n − m',
      '  j ← m − 1                        ▸ compare right to left',
      '  while j ≥ 0 and P[j] = T[s + j]: j ← j − 1',
      '  if j < 0: report match at s; s ← s + (s + m < n ? m − last[T[s + m]] : 1)',
      '  else: s ← s + max(1, j − last[T[s + j]])',
    ],
  },
  'z-algorithm': {
    id: 'z-algorithm',
    name: 'Z-Algorithm',
    pseudocode: [
      "S ← P + '$' + T; l ← 0; r ← 0     ▸ Z-box is S[l..r)",
      'for i ← 1 to |S| − 1',
      '  if i < r: Z[i] ← min(r − i, Z[i − l])   ▸ reuse the box',
      '  while i + Z[i] < |S| and S[Z[i]] = S[i + Z[i]]: Z[i]++',
      '  if i + Z[i] > r: l ← i; r ← i + Z[i]',
      '  if Z[i] = m: match at i − m − 1',
    ],
  },
  manacher: {
    id: 'manacher',
    name: "Manacher's Algorithm",
    pseudocode: [
      "t ← '#' + s₀ + '#' + s₁ + … + '#'",
      'C ← 0; R ← 0                       ▸ rightmost palindrome',
      'for i ← 0 to |t| − 1',
      '  mirror ← 2·C − i',
      '  if i < R: P[i] ← min(R − i, P[mirror])',
      '  while t[i − P[i] − 1] = t[i + P[i] + 1]: P[i]++',
      '  if i + P[i] > R: C ← i; R ← i + P[i]',
      'answer ← centre with the largest P[i]',
    ],
  },
};

const INTRO: Record<StringAlgorithmId, string> = {
  naive:
    'Goal: find every place the pattern appears in the text. The naive method tries every starting shift and compares the pattern character by character – simple, but it re-checks the same text over and over.',
  kmp: 'Goal: find every match without ever moving backwards in the text. First KMP studies the pattern itself: lps[i] = length of the longest proper prefix of P[0..i] that is also a suffix. On a mismatch that table says how much of the pattern is already matched.',
  'rabin-karp':
    'Goal: find every match by comparing numbers instead of strings. Each window of the text gets a hash; only when the window hash equals the pattern hash do we compare characters. The hash of the next window is computed from the previous one in O(1) ("rolling").',
  'boyer-moore':
    'Goal: find every match while skipping as much text as possible. Boyer-Moore compares the pattern from right to left; on a mismatch it looks up where the offending text character last occurs in the pattern and jumps the pattern forward to line them up.',
  'z-algorithm':
    "Goal: find every match in linear time. Glue the pattern and text together as S = P + '$' + T. Z[i] is the length of the longest substring starting at i that matches a prefix of S – wherever Z[i] equals the pattern length, the pattern occurs.",
  manacher:
    "Goal: find the longest palindromic substring in linear time. Insert '#' between characters so every palindrome has odd length and a single centre. P[i] is the palindrome radius around i; palindromes inside a known bigger palindrome are mirrored instead of recomputed.",
};

interface FrameSpec {
  mode: 'align' | 'single';
  row?: string;
  rowLabel?: string;
  textMarks?: Marks;
  patMarks?: Marks;
  shift?: number;
  pointers?: CellPointer[];
  aux?: AuxRow;
  chips?: Chip[];
}

/** Records string-matching runs as frames. */
class StringTracer {
  readonly rec = new FrameRecorder<StringState>();
  comparisons = 0;
  readonly matches: number[] = [];

  constructor(
    readonly text: string,
    readonly pattern: string,
  ) {}

  snap(spec: FrameSpec, note: string, line: number, vars: Vars = {}): boolean {
    const matched = new Set<number>();
    for (const s of this.matches) for (let k = 0; k < this.pattern.length; k++) matched.add(s + k);
    let text: CellDatum[];
    let textLabel: string;
    if (spec.mode === 'single') {
      const row = spec.row ?? '';
      textLabel = spec.rowLabel ?? '';
      text = [...row].map((c, i) => ({
        id: `s${i}`,
        value: c,
        caption: String(i),
        state: spec.textMarks?.get(i) ?? 'default',
      }));
    } else {
      textLabel = 'Text T';
      text = [...this.text].map((c, i) => ({
        id: `t${i}`,
        value: c,
        caption: String(i),
        state: spec.textMarks?.get(i) ?? (matched.has(i) ? 'sorted' : 'default'),
      }));
    }
    const pattern: CellDatum[] =
      spec.mode === 'align'
        ? [...this.pattern].map((c, j) => ({
            id: `p${j}`,
            value: c,
            caption: String(j),
            state: spec.patMarks?.get(j) ?? 'default',
          }))
        : [];
    return this.rec.add({
      state: {
        mode: spec.mode,
        text,
        textLabel,
        pattern,
        shift: spec.shift ?? 0,
        pointers: spec.pointers ?? [],
        aux: spec.aux,
        matches: [...this.matches],
        comparisons: this.comparisons,
        chips: spec.chips ?? [],
      },
      note,
      line,
      vars: { ...vars, comparisons: this.comparisons, matches: this.matches.length },
    });
  }
}

const marks = (...entries: [number, VisualState][]): Marks => new Map(entries);
const show = (c: string | undefined): string => (c === undefined ? '∅' : `'${c}'`);

/** Pure frame generators for the string algorithms. */
@Injectable({ providedIn: 'root' })
export class StringsEngine {
  info(id: StringAlgorithmId): AlgorithmInfo {
    return INFO[id];
  }

  generate(
    id: StringAlgorithmId,
    text: string,
    pattern: string,
    modulus = 101,
  ): Frame<StringState>[] {
    const t = new StringTracer(text, id === 'manacher' ? '' : pattern);
    switch (id) {
      case 'naive':
        this.naive(t);
        break;
      case 'kmp':
        this.kmp(t);
        break;
      case 'rabin-karp':
        this.rabinKarp(t, modulus);
        break;
      case 'boyer-moore':
        this.boyerMoore(t);
        break;
      case 'z-algorithm':
        this.z(t);
        break;
      case 'manacher':
        this.manacher(t);
        break;
    }
    return t.rec.frames();
  }

  // ── helpers shared by the matchers ───────────────────────────────────

  private summary(t: StringTracer, spec: FrameSpec, extra = ''): void {
    const n = t.text.length;
    const m = t.pattern.length;
    const where = t.matches.length
      ? `at index ${t.matches.join(', ')}`
      : '– the pattern does not occur';
    t.snap(
      { ...spec, textMarks: undefined, patMarks: undefined, pointers: [] },
      `Done${t.rec.truncated ? ' (animation shortened)' : ''}: ${t.matches.length} match${t.matches.length === 1 ? '' : 'es'} ${where}. ${t.comparisons} character comparisons for n = ${n}, m = ${m}.${extra}`,
      -1,
      { n, m },
    );
  }

  private naive(t: StringTracer): void {
    const { text: T, pattern: P } = t;
    const n = T.length;
    const m = P.length;
    t.snap({ mode: 'align', shift: 0 }, INTRO.naive, -1, { n, m });
    for (let s = 0; s <= n - m; s++) {
      t.snap(
        { mode: 'align', shift: s, pointers: [{ index: s, label: 's', tone: 'active' }] },
        `Try shift s = ${s}: line the pattern up under T[${s}..${s + m - 1}].`,
        0,
        { s },
      );
      let j = 0;
      while (j < m) {
        t.comparisons++;
        const ok = T[s + j] === P[j];
        const tm = marks([s + j, ok ? 'found' : 'swap']);
        const pm = marks([j, ok ? 'found' : 'swap']);
        for (let k = 0; k < j; k++) {
          tm.set(s + k, 'found');
          pm.set(k, 'found');
        }
        t.snap(
          {
            mode: 'align',
            shift: s,
            textMarks: tm,
            patMarks: pm,
            pointers: [{ index: s + j, label: 's+j' }],
          },
          ok
            ? `T[${s + j}] = ${show(T[s + j])} equals P[${j}] = ${show(P[j])} – keep going.`
            : `T[${s + j}] = ${show(T[s + j])} ≠ P[${j}] = ${show(P[j])} – mismatch, this shift fails.`,
          2,
          { s, j },
        );
        if (!ok) break;
        j++;
        if (t.rec.truncated) return;
      }
      if (j === m) {
        t.matches.push(s);
        t.snap(
          { mode: 'align', shift: s },
          `All ${m} characters matched → the pattern occurs at index ${s}.`,
          3,
          { s },
        );
      } else {
        t.snap(
          { mode: 'align', shift: s },
          `Slide the pattern one step right – the naive method forgets everything it just compared.`,
          4,
          { s },
        );
      }
      if (t.rec.truncated) return;
    }
    this.summary(
      t,
      { mode: 'align', shift: Math.max(0, n - m) },
      ` Worst case is (n − m + 1)·m = ${(n - m + 1) * m}.`,
    );
  }

  /** Builds lps[] with frames; returns the table. */
  private buildLps(t: StringTracer): number[] {
    const P = t.pattern;
    const m = P.length;
    const lps = new Array<number>(m).fill(0);
    const known = new Set<number>([0]);
    const aux = (hot: number[] = []): AuxRow => ({
      label: 'lps[i]',
      cells: lps.map((v, i) => ({
        id: `l${i}`,
        value: known.has(i) ? v : '·',
        caption: String(i),
        state: hot.includes(i) ? 'new' : known.has(i) ? 'visited' : 'default',
      })),
    });
    const spec = (pm: Marks, ptrs: CellPointer[], hot: number[] = []): FrameSpec => ({
      mode: 'single',
      row: P,
      rowLabel: 'Pattern P (building the table)',
      textMarks: pm,
      pointers: ptrs,
      aux: aux(hot),
    });
    t.snap(
      spec(new Map(), [], [0]),
      `lps[0] = 0 always – a single character has no proper prefix that is also a suffix.`,
      0,
      { i: 1, len: 0 },
    );
    let len = 0;
    let i = 1;
    while (i < m) {
      const ok = P[i] === P[len];
      const ptrs: CellPointer[] = [
        { index: i, label: 'i', tone: 'active' },
        { index: len, label: 'len', tone: 'pivot', above: true },
      ];
      t.snap(
        spec(marks([i, 'compare'], [len, 'compare']), ptrs),
        `Compare P[i=${i}] = ${show(P[i])} with P[len=${len}] = ${show(P[len])} → ${ok ? 'equal' : 'different'}.`,
        1,
        { i, len },
      );
      if (ok) {
        len++;
        lps[i] = len;
        known.add(i);
        t.snap(
          spec(marks([i, 'found']), ptrs, [i]),
          `They match, so the prefix/suffix grows: len = ${len} and lps[${i}] = ${len} – P[0..${len - 1}] is also the suffix ending at ${i}.`,
          2,
          { i, len, [`lps[${i}]`]: len },
        );
        i++;
      } else if (len > 0) {
        const prev = len;
        len = lps[len - 1];
        t.snap(
          spec(marks([i, 'swap']), ptrs),
          `Mismatch with len = ${prev} > 0: fall back to the next shorter border, len = lps[${prev - 1}] = ${len}, and compare again (i stays).`,
          3,
          { i, len },
        );
      } else {
        lps[i] = 0;
        known.add(i);
        t.snap(
          spec(marks([i, 'swap']), ptrs, [i]),
          `Mismatch and len = 0: no border ends here, so lps[${i}] = 0.`,
          4,
          { i, len },
        );
        i++;
      }
      if (t.rec.truncated) break;
    }
    return lps;
  }

  private kmp(t: StringTracer): void {
    const { text: T, pattern: P } = t;
    const n = T.length;
    const m = P.length;
    t.snap({ mode: 'single', row: P, rowLabel: 'Pattern P' }, INTRO.kmp, -1, { n, m });
    const lps = this.buildLps(t);
    const lpsRow = (j: number): AuxRow => ({
      label: 'lps[] (under the pattern)',
      cells: lps.map((v, k) => ({
        id: `l${k}`,
        value: v,
        caption: String(k),
        state: k === j - 1 ? 'pivot' : 'visited',
      })),
    });
    t.snap(
      { mode: 'align', shift: 0, aux: lpsRow(0) },
      `Failure table ready: [${lps.join(', ')}]. Now scan the text once from left to right.`,
      5,
      { i: 0, j: 0 },
    );
    let i = 0;
    let j = 0;
    while (i < n && !t.rec.truncated) {
      t.comparisons++;
      const ok = T[i] === P[j];
      const s = i - j;
      const tm = new Map<number, VisualState>();
      const pm = new Map<number, VisualState>();
      for (let k = 0; k < j; k++) {
        tm.set(s + k, 'found');
        pm.set(k, 'found');
      }
      tm.set(i, ok ? 'found' : 'swap');
      pm.set(j, ok ? 'found' : 'swap');
      const ptrs: CellPointer[] = [{ index: i, label: 'i', tone: 'active' }];
      t.snap(
        { mode: 'align', shift: s, textMarks: tm, patMarks: pm, pointers: ptrs, aux: lpsRow(j) },
        `Compare T[i=${i}] = ${show(T[i])} with P[j=${j}] = ${show(P[j])} → ${ok ? 'match' : 'mismatch'}.`,
        7,
        { i, j, shift: s },
      );
      if (ok) {
        i++;
        j++;
        if (j === m) {
          t.matches.push(i - m);
          const nj = lps[j - 1];
          t.snap(
            { mode: 'align', shift: i - m, pointers: ptrs, aux: lpsRow(j) },
            `Full match at index ${i - m}! Instead of restarting, reuse the border: j = lps[${m - 1}] = ${nj}.`,
            8,
            { i, j: nj },
          );
          j = nj;
        }
      } else if (j > 0) {
        const nj = lps[j - 1];
        t.snap(
          { mode: 'align', shift: i - nj, pointers: ptrs, aux: lpsRow(j) },
          `Mismatch after ${j} matched chars: the first lps[${j - 1}] = ${nj} of them are still a valid prefix, so set j = ${nj} and slide the pattern – i does not move back.`,
          9,
          { i, j: nj, slide: j - nj },
        );
        j = nj;
      } else {
        i++;
        t.snap(
          {
            mode: 'align',
            shift: i,
            pointers: [{ index: Math.min(i, n - 1), label: 'i', tone: 'active' }],
            aux: lpsRow(0),
          },
          `Mismatch at the very first pattern character – just advance i to ${i}.`,
          10,
          { i, j },
        );
      }
    }
    this.summary(
      t,
      { mode: 'align', shift: Math.max(0, Math.min(i - j, n - m)), aux: lpsRow(0) },
      ` KMP never needs more than 2n = ${2 * n} comparisons.`,
    );
  }

  private rabinKarp(t: StringTracer, q: number): void {
    const { text: T, pattern: P } = t;
    const n = T.length;
    const m = P.length;
    const d = 256;
    const code = (c: string) => c.charCodeAt(0);
    let h = 1;
    for (let k = 0; k < m - 1; k++) h = (h * d) % q;
    let p = 0;
    let w = 0;
    for (let k = 0; k < m; k++) {
      p = (d * p + code(P[k])) % q;
      w = (d * w + code(T[k])) % q;
    }
    const chips = (s: number, hit?: 'match' | 'spurious' | 'differ'): Chip[] => [
      { label: 'hash(P)', value: String(p), tone: 'info' },
      {
        label: `hash(T[${s}..${s + m - 1}])`,
        value: String(w),
        tone: hit === 'differ' ? 'bad' : hit ? 'good' : 'info',
      },
      { label: 'd, q', value: `${d}, ${q}` },
    ];
    let spurious = 0;
    t.snap({ mode: 'align', shift: 0, chips: chips(0) }, INTRO['rabin-karp'], -1, { d, q, n, m });
    t.snap(
      { mode: 'align', shift: 0, chips: chips(0) },
      `Pre-compute h = d^(m−1) mod q = ${d}^${m - 1} mod ${q} = ${h}: the weight of the character that leaves the window.`,
      0,
      { h },
    );
    t.snap(
      {
        mode: 'align',
        shift: 0,
        chips: chips(0),
        textMarks: new Map(
          Array.from({ length: m }, (_, k) => [k, 'frontier'] as [number, VisualState]),
        ),
      },
      `Hash = character codes read as a base-${d} number, mod ${q}. hash(P = "${P}") = ${p}, hash of the first window "${T.slice(0, m)}" = ${w}.`,
      1,
      { p, t: w },
    );
    for (let s = 0; s <= n - m && !t.rec.truncated; s++) {
      const win = new Map(
        Array.from({ length: m }, (_, k) => [s + k, 'frontier'] as [number, VisualState]),
      );
      const equal = p === w;
      t.snap(
        {
          mode: 'align',
          shift: s,
          textMarks: win,
          chips: chips(s, equal ? 'match' : 'differ'),
          pointers: [{ index: s, label: 's', tone: 'active' }],
        },
        equal
          ? `Window ${s}: hash ${w} = pattern hash ${p} – possible match, verify the characters.`
          : `Window ${s}: hash ${w} ≠ ${p} – definitely not a match, no character comparisons needed.`,
        3,
        { s, p, t: w },
      );
      if (equal) {
        let k = 0;
        while (k < m && T[s + k] === P[k]) {
          t.comparisons++;
          k++;
        }
        if (k < m) t.comparisons++;
        const tm = new Map<number, VisualState>();
        const pm = new Map<number, VisualState>();
        for (let x = 0; x < Math.min(m, k + 1); x++) {
          const ok = x < k;
          tm.set(s + x, ok ? 'found' : 'swap');
          pm.set(x, ok ? 'found' : 'swap');
        }
        if (k === m) {
          t.matches.push(s);
          t.snap(
            { mode: 'align', shift: s, textMarks: tm, patMarks: pm, chips: chips(s, 'match') },
            `All ${m} characters agree → real match at index ${s}.`,
            4,
            { s },
          );
        } else {
          spurious++;
          t.snap(
            { mode: 'align', shift: s, textMarks: tm, patMarks: pm, chips: chips(s, 'spurious') },
            `Spurious hit! The hashes collided but T[${s + k}] = ${show(T[s + k])} ≠ P[${k}] = ${show(P[k])}. A bigger prime q makes this rarer.`,
            4,
            { s, spurious },
          );
        }
      }
      if (s < n - m) {
        const out = code(T[s]);
        const inn = code(T[s + m]);
        const raw = d * (w - out * h) + inn;
        const next = ((raw % q) + q) % q;
        t.snap(
          {
            mode: 'align',
            shift: s,
            textMarks: marks([s, 'removed'], [s + m, 'new']),
            chips: chips(s),
          },
          `Roll the hash: drop ${show(T[s])} (code ${out}), add ${show(T[s + m])} (code ${inn}): t = (${d}·(${w} − ${out}·${h}) + ${inn}) mod ${q} = ${next}.`,
          5,
          { out, in: inn, t: next },
        );
        w = next;
      }
    }
    this.summary(
      t,
      { mode: 'align', shift: Math.max(0, n - m), chips: chips(Math.max(0, n - m)) },
      ` Spurious hits: ${spurious}.`,
    );
  }

  private boyerMoore(t: StringTracer): void {
    const { text: T, pattern: P } = t;
    const n = T.length;
    const m = P.length;
    const last = new Map<string, number>();
    for (let j = 0; j < m; j++) last.set(P[j], j);
    const lastOf = (c: string | undefined) => (c === undefined ? -1 : (last.get(c) ?? -1));
    const chars = [...new Set([...P])].sort();
    const table = (hot?: string): AuxRow => ({
      label: 'bad-character table: last[c] (caption = index)',
      cells: chars.map((c) => ({
        id: `b${c}`,
        value: c,
        caption: String(last.get(c)),
        state: c === hot ? 'pivot' : 'visited',
      })),
    });
    t.snap({ mode: 'align', shift: 0, aux: table() }, INTRO['boyer-moore'], -1, { n, m });
    t.snap(
      { mode: 'align', shift: 0, aux: table() },
      `Pre-compute last[c] for every pattern character: ${chars.map((c) => `${c}→${last.get(c)}`).join(', ')}. Any other character has last = −1.`,
      0,
      {},
    );
    let s = 0;
    while (s <= n - m && !t.rec.truncated) {
      t.snap(
        {
          mode: 'align',
          shift: s,
          aux: table(),
          pointers: [{ index: s, label: 's', tone: 'active' }],
        },
        `Align the pattern at shift s = ${s} and compare from its last character (j = ${m - 1}).`,
        3,
        { s, j: m - 1 },
      );
      let j = m - 1;
      const tm = new Map<number, VisualState>();
      const pm = new Map<number, VisualState>();
      while (j >= 0) {
        t.comparisons++;
        const ok = P[j] === T[s + j];
        tm.set(s + j, ok ? 'found' : 'swap');
        pm.set(j, ok ? 'found' : 'swap');
        t.snap(
          {
            mode: 'align',
            shift: s,
            textMarks: new Map(tm),
            patMarks: new Map(pm),
            aux: table(),
            pointers: [{ index: s + j, label: 's+j' }],
          },
          ok
            ? `P[${j}] = ${show(P[j])} equals T[${s + j}] – move left.`
            : `P[${j}] = ${show(P[j])} ≠ T[${s + j}] = ${show(T[s + j])} – mismatch.`,
          4,
          { s, j },
        );
        if (!ok) break;
        j--;
      }
      if (j < 0) {
        t.matches.push(s);
        const nextChar = s + m < n ? T[s + m] : undefined;
        const step = s + m < n ? m - lastOf(nextChar) : 1;
        t.snap(
          { mode: 'align', shift: s, aux: table(nextChar) },
          `Match at index ${s}! ${s + m < n ? `Next text char T[${s + m}] = ${show(nextChar)} has last = ${lastOf(nextChar)}, so shift by m − last = ${m} − (${lastOf(nextChar)}) = ${step}.` : 'End of text – shift by 1.'}`,
          5,
          { s, shift: step },
        );
        s += step;
      } else {
        const bad = T[s + j];
        const l = lastOf(bad);
        const step = Math.max(1, j - l);
        t.snap(
          { mode: 'align', shift: s, textMarks: tm, patMarks: pm, aux: table(bad) },
          l < 0
            ? `${show(bad)} never occurs in the pattern, so no alignment can use it – jump past it: shift = max(1, j − last) = max(1, ${j} − (−1)) = ${step}.`
            : `Line up the last ${show(bad)} in the pattern (index ${l}) with the text: shift = max(1, j − last[${bad}]) = max(1, ${j} − ${l}) = ${step}.`,
          6,
          { s, j, [`last[${bad}]`]: l, shift: step },
        );
        s += step;
      }
    }
    this.summary(t, { mode: 'align', shift: Math.max(0, Math.min(s, n - m)), aux: table() });
  }

  private z(t: StringTracer): void {
    const { text: T, pattern: P } = t;
    const m = P.length;
    const S = `${P}$${T}`;
    const N = S.length;
    const Z = new Array<number>(N).fill(0);
    const known = new Set<number>();
    const row = (hot = -1): AuxRow => ({
      label: 'Z[i]',
      cells: Z.map((v, i) => ({
        id: `z${i}`,
        value: i === 0 ? '–' : known.has(i) ? v : '·',
        caption: String(i),
        state:
          i === hot
            ? 'new'
            : known.has(i) && v === m
              ? 'found'
              : known.has(i)
                ? 'visited'
                : 'default',
      })),
    });
    const box = (l: number, r: number, extra: [number, VisualState][] = []): Marks => {
      const mk = new Map<number, VisualState>();
      for (let k = l; k < r; k++) mk.set(k, 'frontier');
      mk.set(m, 'muted');
      for (const [k, v] of extra) mk.set(k, v);
      return mk;
    };
    const spec = (mk: Marks, ptrs: CellPointer[], hot = -1): FrameSpec => ({
      mode: 'single',
      row: S,
      rowLabel: "S = P + '$' + T",
      textMarks: mk,
      pointers: ptrs,
      aux: row(hot),
    });
    t.snap(spec(box(0, 0), []), INTRO['z-algorithm'], -1, { m, '|S|': N });
    let l = 0;
    let r = 0;
    for (let i = 1; i < N && !t.rec.truncated; i++) {
      const ptrs = (): CellPointer[] => [
        { index: i, label: 'i', tone: 'active' },
        ...(r > l
          ? [
              { index: l, label: 'l', tone: 'frontier' as VisualState, above: true },
              { index: r - 1, label: 'r', tone: 'frontier' as VisualState, above: true },
            ]
          : []),
      ];
      if (i < r) {
        Z[i] = Math.min(r - i, Z[i - l]);
        t.snap(
          spec(
            box(l, r, [
              [i, 'active'],
              [i - l, 'pivot'],
            ]),
            ptrs(),
          ),
          `i = ${i} lies inside the Z-box [${l}, ${r}) which copies the prefix, so S[${i}..] starts like S[${i - l}..]: Z[${i}] ≥ min(r − i, Z[i − l]) = min(${r - i}, ${Z[i - l]}) = ${Z[i]}.`,
          2,
          { i, l, r, [`Z[${i - l}]`]: Z[i - l], 'Z[i]': Z[i] },
        );
      }
      while (i + Z[i] < N && S[Z[i]] === S[i + Z[i]]) {
        t.comparisons++;
        t.snap(
          spec(
            box(l, r, [
              [Z[i], 'found'],
              [i + Z[i], 'found'],
            ]),
            ptrs(),
          ),
          `S[${Z[i]}] = ${show(S[Z[i]])} equals S[${i + Z[i]}] – extend Z[${i}] to ${Z[i] + 1}.`,
          3,
          { i, 'Z[i]': Z[i] + 1 },
        );
        Z[i]++;
        if (t.rec.truncated) break;
      }
      if (i + Z[i] < N) {
        t.comparisons++;
        t.snap(
          spec(
            box(l, r, [
              [Z[i], 'swap'],
              [i + Z[i], 'swap'],
            ]),
            ptrs(),
          ),
          `S[${Z[i]}] = ${show(S[Z[i]])} ≠ S[${i + Z[i]}] = ${show(S[i + Z[i]])} – Z[${i}] stops at ${Z[i]}.`,
          3,
          { i, 'Z[i]': Z[i] },
        );
      }
      known.add(i);
      if (i + Z[i] > r) {
        l = i;
        r = i + Z[i];
        t.snap(
          spec(box(l, r, [[i, 'active']]), ptrs(), i),
          `Z[${i}] = ${Z[i]} reaches further right, so the Z-box becomes [${l}, ${r}).`,
          4,
          { i, l, r },
        );
      }
      if (Z[i] === m) {
        t.matches.push(i - m - 1);
        t.snap(
          spec(
            box(
              l,
              r,
              Array.from({ length: m }, (_, k) => [i + k, 'sorted'] as [number, VisualState]),
            ),
            ptrs(),
            i,
          ),
          `Z[${i}] = ${m} = pattern length → the pattern occurs in T at index i − m − 1 = ${i} − ${m} − 1 = ${i - m - 1}.`,
          5,
          { i, match: i - m - 1 },
        );
      }
    }
    this.summary(t, { ...spec(box(0, 0), []) }, ` Z-array: [${Z.slice(1).join(', ')}].`);
  }

  private manacher(t: StringTracer): void {
    const s = t.text;
    const tt = `#${[...s].join('#')}#`;
    const N = tt.length;
    const P = new Array<number>(N).fill(0);
    const known = new Set<number>();
    const row = (hot = -1): AuxRow => ({
      label: 'P[i] (palindrome radius)',
      cells: P.map((v, i) => ({
        id: `r${i}`,
        value: known.has(i) || i === hot ? v : '·',
        caption: String(i),
        state: i === hot ? 'new' : known.has(i) ? 'visited' : 'default',
      })),
    });
    const spec = (mk: Marks, ptrs: CellPointer[], hot = -1): FrameSpec => ({
      mode: 'single',
      row: tt,
      rowLabel: "t = s with '#' between characters",
      textMarks: mk,
      pointers: ptrs,
      aux: row(hot),
    });
    const span = (
      c: number,
      r: number,
      state: VisualState,
      extra: [number, VisualState][] = [],
    ): Marks => {
      const mk = new Map<number, VisualState>();
      for (let k = c - r; k <= c + r; k++) if (k >= 0 && k < N) mk.set(k, state);
      for (const [k, v] of extra) mk.set(k, v);
      return mk;
    };
    t.snap(spec(new Map(), []), INTRO.manacher, -1, { n: s.length, '|t|': N });
    t.snap(
      spec(new Map(), []),
      `Transformed string t = "${tt}" (length ${N}). Every palindrome of s is now an odd palindrome of t centred on a character or a '#'.`,
      0,
      {},
    );
    let C = 0;
    let R = 0;
    let best = 0;
    let bestC = 0;
    for (let i = 0; i < N && !t.rec.truncated; i++) {
      const mirror = 2 * C - i;
      const ptrs: CellPointer[] = [
        { index: i, label: 'i', tone: 'active' },
        { index: C, label: 'C', tone: 'pivot', above: true },
        { index: Math.min(R, N - 1), label: 'R', tone: 'frontier', above: true },
        ...(i < R && mirror >= 0
          ? [{ index: mirror, label: 'mirror', tone: 'compare' as VisualState }]
          : []),
      ];
      if (i < R) {
        P[i] = Math.min(R - i, P[mirror]);
        t.snap(
          spec(
            span(C, R - C, 'frontier', [
              [i, 'active'],
              [mirror, 'compare'],
            ]),
            ptrs,
            i,
          ),
          `i = ${i} is inside the palindrome centred at C = ${C} (reaching R = ${R}), so its mirror ${mirror} = 2·${C} − ${i} has a known radius: P[i] starts at min(R − i, P[mirror]) = min(${R - i}, ${P[mirror]}) = ${P[i]}.`,
          4,
          { i, C, R, mirror, 'P[i]': P[i] },
        );
      } else {
        t.snap(
          spec(new Map([[i, 'active']]), ptrs, i),
          `i = ${i} is beyond R = ${R}: nothing is known, start with P[i] = 0 and expand.`,
          3,
          { i, C, R },
        );
      }
      while (i - P[i] - 1 >= 0 && i + P[i] + 1 < N && tt[i - P[i] - 1] === tt[i + P[i] + 1]) {
        t.comparisons++;
        P[i]++;
        t.snap(
          spec(span(i, P[i], 'found', [[i, 'active']]), ptrs, i),
          `t[${i - P[i]}] = ${show(tt[i - P[i]])} equals t[${i + P[i]}] – the palindrome around ${i} grows to radius ${P[i]}.`,
          5,
          { i, 'P[i]': P[i] },
        );
      }
      if (i - P[i] - 1 >= 0 && i + P[i] + 1 < N) t.comparisons++;
      known.add(i);
      if (P[i] > best) {
        best = P[i];
        bestC = i;
      }
      if (i + P[i] > R) {
        C = i;
        R = i + P[i];
        t.snap(
          spec(span(C, P[i], 'frontier'), ptrs, i),
          `This palindrome reaches further right: C = ${C}, R = ${R}.`,
          6,
          { C, R },
        );
      }
    }
    const start = (bestC - best) / 2;
    const answer = s.slice(start, start + best);
    t.snap(
      spec(span(bestC, best, 'sorted'), []),
      `Largest radius P[${bestC}] = ${best} → the longest palindromic substring is "${answer}" (length ${best}, starting at index ${start} of s). ${t.comparisons} expansion checks – linear time.`,
      7,
      { answer, length: best, start },
    );
  }
}

/** Reference implementations used by the specs and by the store's summary chips. */
export function bruteMatches(text: string, pattern: string): number[] {
  const out: number[] = [];
  if (!pattern) return out;
  for (let s = 0; s + pattern.length <= text.length; s++)
    if (text.slice(s, s + pattern.length) === pattern) out.push(s);
  return out;
}

export function brutePalindrome(s: string): string {
  let best = '';
  for (let i = 0; i < s.length; i++)
    for (let j = i; j < s.length; j++) {
      const sub = s.slice(i, j + 1);
      if (sub.length > best.length && sub === [...sub].reverse().join('')) best = sub;
    }
  return best;
}
