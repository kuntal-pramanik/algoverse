import { InputError } from '../../../shared/input/parse';

/** A parsed regular expression; `from`/`to` are its place in the pattern text. */
export type Re =
  | { readonly kind: 'char'; readonly c: string; readonly from: number; readonly to: number }
  | {
      readonly kind: 'cat' | 'alt';
      readonly a: Re;
      readonly b: Re;
      readonly from: number;
      readonly to: number;
    }
  | {
      readonly kind: 'star' | 'plus' | 'opt';
      readonly a: Re;
      readonly from: number;
      readonly to: number;
    };

export const EPS = 'ε';
const MAX_PATTERN = 24;

/** Reads a pattern of letters, digits, | * + ? and brackets. */
export function parseRegex(text: string | undefined): Re {
  const src = (text ?? '').replace(/\s+/g, '');
  if (!src) throw new InputError('Type a pattern first, e.g. (a|b)*abb.');
  if (src.length > MAX_PATTERN)
    throw new InputError(`Keep the pattern to at most ${MAX_PATTERN} characters.`);
  const bad = [...src].find((c) => !/[a-z0-9|*+?()]/.test(c));
  if (bad)
    throw new InputError(
      `"${bad}" cannot be used: write lower-case letters, digits, |, *, +, ? and brackets.`,
    );
  let i = 0;
  const alt = (): Re => {
    let left = cat();
    while (src[i] === '|') {
      i++;
      const right = cat();
      left = { kind: 'alt', a: left, b: right, from: left.from, to: right.to };
    }
    return left;
  };
  const cat = (): Re => {
    if (i >= src.length || src[i] === '|' || src[i] === ')')
      throw new InputError(
        `Something is missing at position ${i + 1}: "|" and brackets need a pattern on both sides.`,
      );
    let left = post();
    while (i < src.length && src[i] !== '|' && src[i] !== ')') {
      const right = post();
      left = { kind: 'cat', a: left, b: right, from: left.from, to: right.to };
    }
    return left;
  };
  const post = (): Re => {
    let a = atom();
    while ('*+?'.includes(src[i] ?? '-')) {
      const kind = src[i] === '*' ? 'star' : src[i] === '+' ? 'plus' : 'opt';
      i++;
      a = { kind, a, from: a.from, to: i };
    }
    return a;
  };
  const atom = (): Re => {
    const c = src[i];
    if (c === '(') {
      const from = i++;
      const inner = alt();
      if (src[i] !== ')') throw new InputError('A "(" is never closed.');
      i++;
      return { ...inner, from, to: i };
    }
    if (c === undefined || '*+?'.includes(c))
      throw new InputError(`"${c ?? 'end'}" at position ${i + 1} has nothing to repeat.`);
    i++;
    return { kind: 'char', c, from: i - 1, to: i };
  };
  const re = alt();
  if (i < src.length) throw new InputError(`The ")" at position ${i + 1} was never opened.`);
  return re;
}

export const patternText = (text: string | undefined): string => (text ?? '').replace(/\s+/g, '');

/** The letters the pattern uses, sorted. */
export function alphabetOf(re: Re): string[] {
  const out = new Set<string>();
  const walk = (r: Re): void => {
    if (r.kind === 'char') out.add(r.c);
    else if (r.kind === 'cat' || r.kind === 'alt') {
      walk(r.a);
      walk(r.b);
    } else walk(r.a);
  };
  walk(re);
  return [...out].sort();
}

export interface NfaState {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}
export interface NfaEdge {
  readonly from: number;
  readonly to: number;
  /** A letter or ε. */
  readonly label: string;
  readonly bend?: number;
}
export interface Nfa {
  readonly states: readonly NfaState[];
  readonly edges: readonly NfaEdge[];
  readonly start: number;
  readonly accept: number;
}

/** What one piece of the pattern added to the automaton. */
export interface BuildStep {
  readonly node: Re;
  readonly states: readonly number[];
  readonly edges: readonly number[];
  readonly start: number;
  readonly end: number;
}

const DX = 62;
const DY = 58;

interface Size {
  readonly w: number;
  readonly h: number;
}
function sizeOf(r: Re): Size {
  if (r.kind === 'char') return { w: 1, h: 1 };
  if (r.kind === 'cat' || r.kind === 'alt') {
    const a = sizeOf(r.a);
    const b = sizeOf(r.b);
    return r.kind === 'cat'
      ? { w: a.w + 1 + b.w, h: Math.max(a.h, b.h) }
      : { w: Math.max(a.w, b.w) + 2, h: a.h + b.h };
  }
  const a = sizeOf(r.a);
  return { w: a.w + 2, h: a.h + 1 };
}

/** Thompson's construction. States are numbered left to right; `steps` follow the pattern bottom-up. */
export function thompson(re: Re): { readonly nfa: Nfa; readonly steps: readonly BuildStep[] } {
  const raw: { x: number; y: number }[] = [];
  const edges: NfaEdge[] = [];
  const steps: BuildStep[] = [];
  const state = (x: number, y: number) => raw.push({ x, y }) - 1;
  const edge = (from: number, to: number, label: string, bend?: number) =>
    edges.push({ from, to, label, ...(bend ? { bend } : {}) }) - 1;

  const build = (r: Re, x: number, cy: number): { start: number; end: number } => {
    const s0 = raw.length;
    const e0 = edges.length;
    const size = sizeOf(r);
    let start: number;
    let end: number;
    if (r.kind === 'char') {
      start = state(x, cy);
      end = state(x + 1, cy);
      edge(start, end, r.c);
    } else if (r.kind === 'cat') {
      const a = build(r.a, x, cy);
      const b = build(r.b, x + sizeOf(r.a).w + 1, cy);
      const e1 = edges.length;
      edge(a.end, b.start, EPS);
      steps.push({
        node: r,
        states: [],
        edges: range(e1, edges.length),
        start: a.start,
        end: b.end,
      });
      return { start: a.start, end: b.end };
    } else if (r.kind === 'alt') {
      const ha = sizeOf(r.a).h;
      const hb = sizeOf(r.b).h;
      const top = cy - (ha + hb) / 2;
      const a = build(r.a, x + 1, top + ha / 2);
      const b = build(r.b, x + 1, top + ha + hb / 2);
      const s1 = raw.length;
      const e1 = edges.length;
      start = state(x, cy);
      end = state(x + size.w, cy);
      edge(start, a.start, EPS);
      edge(start, b.start, EPS);
      edge(a.end, end, EPS);
      edge(b.end, end, EPS);
      steps.push({
        node: r,
        states: range(s1, raw.length),
        edges: range(e1, edges.length),
        start,
        end,
      });
      return { start, end };
    } else {
      const ha = sizeOf(r.a).h;
      const a = build(r.a, x + 1, cy);
      const s1 = raw.length;
      const e1 = edges.length;
      start = state(x, cy);
      end = state(x + size.w, cy);
      edge(start, a.start, EPS);
      edge(a.end, end, EPS);
      if (r.kind !== 'opt') edge(a.end, a.start, EPS, (ha - 1) * DY + 56);
      if (r.kind !== 'plus') edge(start, end, EPS, (ha - 1) * DY + 56);
      steps.push({
        node: r,
        states: range(s1, raw.length),
        edges: range(e1, edges.length),
        start,
        end,
      });
      return { start, end };
    }
    steps.push({
      node: r,
      states: range(s0, raw.length),
      edges: range(e0, edges.length),
      start,
      end,
    });
    return { start, end };
  };
  const top = build(re, 0, 0);

  // number the states from left to right, top to bottom
  const order = raw.map((_, i) => i).sort((a, b) => raw[a].x - raw[b].x || raw[a].y - raw[b].y);
  const rename = new Map(order.map((old, i) => [old, i]));
  const id = (old: number) => rename.get(old)!;
  return {
    nfa: {
      states: order.map((old, i) => ({
        id: i,
        x: raw[old].x * DX,
        y: Math.round(raw[old].y * DY),
      })),
      edges: edges.map((e) => ({ ...e, from: id(e.from), to: id(e.to) })),
      start: id(top.start),
      accept: id(top.end),
    },
    steps: steps.map((s) => ({
      ...s,
      states: s.states.map(id),
      start: id(s.start),
      end: id(s.end),
    })),
  };
}

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from }, (_, i) => from + i);

/** States reachable from `set` by ε-arrows alone (the set included). */
export function closure(nfa: Nfa, set: Iterable<number>): number[] {
  const seen = new Set(set);
  const todo = [...seen];
  while (todo.length) {
    const s = todo.pop()!;
    for (const e of nfa.edges)
      if (e.from === s && e.label === EPS && !seen.has(e.to)) {
        seen.add(e.to);
        todo.push(e.to);
      }
  }
  return [...seen].sort((a, b) => a - b);
}

/** States reached from `set` by one `c`-arrow. */
export const move = (nfa: Nfa, set: readonly number[], c: string): number[] =>
  [
    ...new Set(nfa.edges.filter((e) => set.includes(e.from) && e.label === c).map((e) => e.to)),
  ].sort((a, b) => a - b);

export interface Dfa {
  /** NFA states inside each DFA state (empty when the DFA did not come from an NFA). */
  readonly sets: readonly (readonly number[])[];
  readonly accepting: readonly boolean[];
  /** `next[s][c]` – a missing entry means "no way on" (a dead end). */
  readonly next: readonly Readonly<Record<string, number>>[];
  readonly alphabet: readonly string[];
}

/** Subset construction, without the steps. */
export function subsetConstruction(nfa: Nfa, alphabet: readonly string[]): Dfa {
  const sets: number[][] = [closure(nfa, [nfa.start])];
  const next: Record<string, number>[] = [];
  for (let d = 0; d < sets.length; d++) {
    next.push({});
    for (const c of alphabet) {
      const u = closure(nfa, move(nfa, sets[d], c));
      if (!u.length) continue;
      let k = sets.findIndex((s) => s.join() === u.join());
      if (k < 0) k = sets.push(u) - 1;
      next[d][c] = k;
    }
  }
  return { sets, next, alphabet, accepting: sets.map((s) => s.includes(nfa.accept)) };
}

/** Whether a DFA accepts the whole text. */
export function dfaAccepts(dfa: Dfa, text: string): boolean {
  let s: number | undefined = 0;
  for (const c of text) {
    s = s === undefined ? undefined : dfa.next[s][c];
    if (s === undefined) return false;
  }
  return dfa.accepting[s];
}

/** Moore's partition refinement: the group of every state of the minimal DFA. */
export function minimise(dfa: Dfa): number[] {
  let group: number[] = dfa.accepting.map((a) => (a ? 1 : 0));
  for (;;) {
    const keys = group.map(
      (g, s) => `${g}|${dfa.alphabet.map((c) => group[dfa.next[s][c] ?? -1] ?? -1).join(',')}`,
    );
    const ids = new Map<string, number>();
    const fresh = keys.map((k) => {
      if (!ids.has(k)) ids.set(k, ids.size);
      return ids.get(k)!;
    });
    if (ids.size === new Set(group).size) return fresh;
    group = fresh;
  }
}

/** Places DFA states by distance from the start (columns), in order of discovery (rows). */
export function dfaLayout(dfa: Dfa): { x: number; y: number }[] {
  const depth = dfa.next.map(() => -1);
  depth[0] = 0;
  const queue = [0];
  while (queue.length) {
    const s = queue.shift()!;
    for (const c of dfa.alphabet) {
      const t = dfa.next[s][c];
      if (t !== undefined && depth[t] < 0) {
        depth[t] = depth[s] + 1;
        queue.push(t);
      }
    }
  }
  const cols = depth.map((d) => Math.max(0, d));
  const count = new Map<number, number>();
  cols.forEach((c) => count.set(c, (count.get(c) ?? 0) + 1));
  const rows = new Map<number, number>();
  return cols.map((col) => {
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    return { x: col * 170, y: Math.round((row - (count.get(col)! - 1) / 2) * 130) };
  });
}

/** DFA arrows, letters on the same arrow merged ("a, b"). */
export function dfaArrows(dfa: Dfa): { from: number; to: number; label: string }[] {
  const out = new Map<string, { from: number; to: number; label: string }>();
  dfa.next.forEach((row, from) =>
    dfa.alphabet.forEach((c) => {
      const to = row[c];
      if (to === undefined) return;
      const key = `${from}>${to}`;
      const old = out.get(key);
      out.set(key, { from, to, label: old ? `${old.label}, ${c}` : c });
    }),
  );
  return [...out.values()];
}
