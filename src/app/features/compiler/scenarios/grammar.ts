import { InputError } from '../../../shared/input/parse';

export const EPSILON = 'ε';
export const END = '$';

export interface Production {
  readonly lhs: string;
  /** Empty for an ε-production. */
  readonly rhs: readonly string[];
}

export interface Grammar {
  readonly start: string;
  /** Non-terminals in order of their first rule. */
  readonly nts: readonly string[];
  readonly terminals: readonly string[];
  readonly prods: readonly Production[];
}

export const isNt = (g: Grammar, x: string): boolean => g.nts.includes(x);
export const prodText = (p: Production): string =>
  `${p.lhs} → ${p.rhs.length ? p.rhs.join(' ') : EPSILON}`;

export const EXPR_GRAMMAR = 'E → E + T | T\nT → T * F | F\nF → ( E ) | id';
export const LL_GRAMMAR = "E → T E'\nE' → + T E' | ε\nT → F T'\nT' → * F T' | ε\nF → ( E ) | id";

const NT = /^[A-Z][A-Za-z0-9]*'*$/;
const MAX_RULES = 14;

/** Reads rules like `E → E + T | T`, one per line or separated by ";". Upper-case words are non-terminals. */
export function parseGrammar(text: string | undefined): Grammar {
  const lines = (text ?? '')
    .split(/[\n;]/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) throw new InputError('Write some rules first, e.g. S → a S b | ε.');
  const prods: Production[] = [];
  const nts: string[] = [];
  for (const line of lines) {
    const m = /^(\S+)\s*(?:->|→|::=)\s*(.*)$/.exec(line);
    if (!m)
      throw new InputError(
        `"${line}" is not a rule. Write a rule as "A → x B | y", with an arrow.`,
      );
    const lhs = m[1];
    if (!NT.test(lhs))
      throw new InputError(`"${lhs}" must start with a capital letter: it is a non-terminal.`);
    if (!nts.includes(lhs)) nts.push(lhs);
    for (const alt of m[2].split('|')) {
      const rhs = alt.trim().split(/\s+/).filter(Boolean);
      const empty = !rhs.length || (rhs.length === 1 && /^(ε|eps|epsilon)$/i.test(rhs[0]));
      if (!empty && rhs.some((x) => /^(ε|eps)$/i.test(x)))
        throw new InputError(`In "${line}", ε must stand alone in its alternative.`);
      prods.push({ lhs, rhs: empty ? [] : rhs });
    }
  }
  if (prods.length > MAX_RULES)
    throw new InputError(`Please keep it to at most ${MAX_RULES} alternatives so the tables fit.`);
  const used = prods.flatMap((p) => p.rhs);
  const missing = used.find((x) => NT.test(x) && !nts.includes(x));
  if (missing) throw new InputError(`"${missing}" is used but has no rule of its own.`);
  if (used.includes(END)) throw new InputError(`"${END}" is reserved for the end of the input.`);
  const terminals = [...new Set(used.filter((x) => !nts.includes(x)))];
  return { start: nts[0], nts, terminals, prods };
}

/** Splits a sentence into the terminals of the grammar (longest first); spaces are optional. */
export function sentenceTokens(g: Grammar, text: string | undefined, max = 16): string[] {
  const src = (text ?? '').trim();
  const terms = [...g.terminals].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let i = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) {
      i++;
      continue;
    }
    const t = terms.find((x) => src.startsWith(x, i));
    if (!t) {
      const word = /^\S+/.exec(src.slice(i))![0];
      throw new InputError(
        `"${word}" is not a terminal of the grammar. Use: ${g.terminals.join(' ')}.`,
      );
    }
    out.push(t);
    i += t.length;
  }
  if (out.length > max) throw new InputError(`Please use at most ${max} tokens.`);
  return out;
}

export type Sets = ReadonlyMap<string, ReadonlySet<string>>;

/** FIRST of a sequence of symbols, given FIRST of every non-terminal. */
export function firstOfSeq(g: Grammar, first: Sets, seq: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const x of seq) {
    if (!isNt(g, x)) {
      out.add(x);
      return out;
    }
    const f = first.get(x)!;
    f.forEach((y) => y !== EPSILON && out.add(y));
    if (!f.has(EPSILON)) return out;
  }
  out.add(EPSILON);
  return out;
}

/** One addition made while computing FIRST or FOLLOW. */
export interface SetChange {
  readonly which: 'first' | 'follow';
  readonly round: number;
  readonly prod: number;
  readonly nt: string;
  readonly added: readonly string[];
  /** The symbol after the non-terminal (FOLLOW), or the sequence whose FIRST was taken. */
  readonly why: string;
}

/** FIRST and FOLLOW by repeating the rules until nothing changes; `changes` lists every addition. */
export function firstFollow(g: Grammar): {
  first: Map<string, Set<string>>;
  follow: Map<string, Set<string>>;
  changes: SetChange[];
  rounds: { first: number; follow: number };
} {
  const first = new Map(g.nts.map((n) => [n, new Set<string>()]));
  const follow = new Map(g.nts.map((n) => [n, new Set<string>()]));
  const changes: SetChange[] = [];
  const add = (set: Set<string>, xs: Iterable<string>) => {
    const added: string[] = [];
    for (const x of xs)
      if (!set.has(x)) {
        set.add(x);
        added.push(x);
      }
    return added;
  };
  let round = 0;
  for (let changed = true; changed;) {
    changed = false;
    round++;
    g.prods.forEach((p, i) => {
      const added = add(first.get(p.lhs)!, firstOfSeq(g, first, p.rhs));
      if (added.length) {
        changed = true;
        changes.push({ which: 'first', round, prod: i, nt: p.lhs, added, why: p.rhs.join(' ') });
      }
    });
  }
  const firstRounds = round;
  follow.get(g.start)!.add(END);
  round = 0;
  for (let changed = true; changed;) {
    changed = false;
    round++;
    g.prods.forEach((p, i) =>
      p.rhs.forEach((x, k) => {
        if (!isNt(g, x)) return;
        const rest = p.rhs.slice(k + 1);
        const f = firstOfSeq(g, first, rest);
        const xs = [...f].filter((y) => y !== EPSILON);
        if (f.has(EPSILON)) xs.push(...follow.get(p.lhs)!);
        const added = add(follow.get(x)!, xs);
        if (added.length) {
          changed = true;
          changes.push({
            which: 'follow',
            round,
            prod: i,
            nt: x,
            added,
            why: rest.length ? rest.join(' ') : '',
          });
        }
      }),
    );
  }
  return { first, follow, changes, rounds: { first: firstRounds, follow: round } };
}

/** LL(1) table: `table[A][t]` lists the production numbers (more than one is a conflict). */
export function llTable(g: Grammar): {
  table: Map<string, Map<string, number[]>>;
  first: Map<string, Set<string>>;
  follow: Map<string, Set<string>>;
} {
  const { first, follow } = firstFollow(g);
  const table = new Map(g.nts.map((n) => [n, new Map<string, number[]>()]));
  const put = (a: string, t: string, i: number) => {
    const row = table.get(a)!;
    const cell = row.get(t) ?? [];
    if (!cell.includes(i)) row.set(t, [...cell, i]);
  };
  g.prods.forEach((p, i) => {
    const f = firstOfSeq(g, first, p.rhs);
    f.forEach((t) => t !== EPSILON && put(p.lhs, t, i));
    if (f.has(EPSILON)) follow.get(p.lhs)!.forEach((t) => put(p.lhs, t, i));
  });
  return { table, first, follow };
}

/** The first non-terminal that can reach itself as the leftmost symbol, if any. */
export function leftRecursive(g: Grammar): string | null {
  const { first } = firstFollow(g);
  const nullable = (x: string) => isNt(g, x) && first.get(x)!.has(EPSILON);
  for (const a of g.nts) {
    const seen = new Set<string>();
    const todo = [a];
    while (todo.length) {
      const x = todo.pop()!;
      for (const p of g.prods.filter((q) => q.lhs === x))
        for (const y of p.rhs) {
          if (!isNt(g, y)) break;
          if (y === a) return a;
          if (!seen.has(y)) {
            seen.add(y);
            todo.push(y);
          }
          if (!nullable(y)) break;
        }
    }
  }
  return null;
}

// ── LR parsing ─────────────────────────────────────────────

export interface Item {
  readonly prod: number;
  readonly dot: number;
  /** LR(1) lookaheads; empty for LR(0) items. */
  readonly look: readonly string[];
}

export interface LrState {
  readonly items: readonly Item[];
  readonly goto: ReadonlyMap<string, number>;
}

export type LrAction =
  | { readonly kind: 'shift'; readonly to: number }
  | { readonly kind: 'reduce'; readonly prod: number }
  | { readonly kind: 'accept' };

export type LrKind = 'lr0' | 'slr' | 'lalr';

/** The grammar with an extra start rule S' → S (production 0). */
export function augment(g: Grammar): Grammar {
  const s = g.start + "'";
  return {
    start: s,
    nts: [s, ...g.nts],
    terminals: g.terminals,
    prods: [{ lhs: s, rhs: [g.start] }, ...g.prods],
  };
}

const itemKey = (it: Item) => `${it.prod}.${it.dot}`;
const coreKey = (items: readonly Item[]) => items.map(itemKey).sort().join(' ');
const fullKey = (items: readonly Item[]) =>
  items
    .map((it) => `${itemKey(it)}/${[...it.look].sort().join(',')}`)
    .sort()
    .join(' ');

/** Closure of a set of items; with lookaheads for LR(1). */
export function closeItems(
  g: Grammar,
  kernel: readonly Item[],
  lr1: boolean,
  first?: Sets,
): Item[] {
  const items = new Map<string, Set<string>>();
  const order: string[] = [];
  const add = (prod: number, dot: number, look: Iterable<string>): boolean => {
    const k = `${prod}.${dot}`;
    let set = items.get(k);
    const isNew = !set;
    if (!set) {
      set = new Set();
      items.set(k, set);
      order.push(k);
    }
    const before = set.size;
    for (const l of look) set.add(l);
    return isNew || set.size !== before;
  };
  const todo: [number, number][] = [];
  for (const it of kernel) if (add(it.prod, it.dot, it.look)) todo.push([it.prod, it.dot]);
  while (todo.length) {
    const [prod, dot] = todo.shift()!;
    const p = g.prods[prod];
    const x = p.rhs[dot];
    if (x === undefined || !isNt(g, x)) continue;
    let look = new Set<string>();
    if (lr1) {
      const f = firstOfSeq(g, first!, p.rhs.slice(dot + 1));
      look = new Set([...f].filter((y) => y !== EPSILON));
      if (f.has(EPSILON)) items.get(`${prod}.${dot}`)!.forEach((l) => look.add(l));
    }
    g.prods.forEach((q, i) => {
      if (q.lhs === x && add(i, 0, look)) todo.push([i, 0]);
    });
  }
  return order.map((k) => {
    const [prod, dot] = k.split('.').map(Number);
    return { prod, dot, look: [...items.get(k)!].sort() };
  });
}

/** Symbols in the order they appear after the dots of a state. */
const nextSymbols = (g: Grammar, items: readonly Item[]) => [
  ...new Set(items.map((it) => g.prods[it.prod].rhs[it.dot]).filter((x) => x !== undefined)),
];

/** The canonical collection of LR(0) items, or of LR(1) items merged by core (LALR). */
export function lrStates(aug: Grammar, kind: LrKind): LrState[] {
  const lr1 = kind === 'lalr';
  const first = lr1 ? firstFollow(aug).first : undefined;
  const states: { items: Item[]; goto: Map<string, number> }[] = [];
  const keyOf = lr1 ? fullKey : coreKey;
  const find = new Map<string, number>();
  const start = closeItems(aug, [{ prod: 0, dot: 0, look: lr1 ? [END] : [] }], lr1, first);
  states.push({ items: start, goto: new Map() });
  find.set(keyOf(start), 0);
  for (const [s] of states.entries()) {
    if (states.length > 60) throw new InputError('This grammar needs too many LR states to draw.');
    for (const x of nextSymbols(aug, states[s].items)) {
      const kernel = states[s].items
        .filter((it) => aug.prods[it.prod].rhs[it.dot] === x)
        .map((it) => ({ ...it, dot: it.dot + 1 }));
      const items = closeItems(aug, kernel, lr1, first);
      const k = keyOf(items);
      let t = find.get(k);
      if (t === undefined) {
        t = states.push({ items, goto: new Map() }) - 1;
        find.set(k, t);
      }
      states[s].goto.set(x, t);
    }
  }
  if (!lr1) return states;
  // LALR: merge the LR(1) states that have the same core
  const groups = new Map<string, number>();
  const into = states.map((st) => {
    const k = coreKey(st.items);
    if (!groups.has(k)) groups.set(k, groups.size);
    return groups.get(k)!;
  });
  const merged: { items: Map<string, Set<string>>; goto: Map<string, number> }[] = [];
  states.forEach((st, i) => {
    const m = (merged[into[i]] ??= { items: new Map(), goto: new Map() });
    for (const it of st.items) {
      const k = itemKey(it);
      const set = m.items.get(k) ?? new Set<string>();
      it.look.forEach((l) => set.add(l));
      m.items.set(k, set);
    }
    st.goto.forEach((t, x) => m.goto.set(x, into[t]));
  });
  return merged.map((m) => ({
    goto: m.goto,
    items: [...m.items].map(([k, look]) => {
      const [prod, dot] = k.split('.').map(Number);
      return { prod, dot, look: [...look].sort() };
    }),
  }));
}

/** ACTION table: `action[state][terminal]` lists every possible action (more than one = conflict). */
export function lrTable(
  aug: Grammar,
  states: readonly LrState[],
  kind: LrKind,
): Map<string, LrAction[]>[] {
  const follow = kind === 'slr' ? firstFollow(aug).follow : null;
  const cols = [...aug.terminals, END];
  return states.map((st) => {
    const row = new Map<string, LrAction[]>();
    const put = (t: string, a: LrAction) => {
      const cell = row.get(t) ?? [];
      if (!cell.some((b) => JSON.stringify(b) === JSON.stringify(a))) row.set(t, [...cell, a]);
    };
    st.goto.forEach((to, x) => {
      if (!aug.nts.includes(x)) put(x, { kind: 'shift', to });
    });
    for (const it of st.items) {
      const p = aug.prods[it.prod];
      if (it.dot < p.rhs.length) continue;
      if (it.prod === 0) {
        put(END, { kind: 'accept' });
        continue;
      }
      const on = kind === 'lr0' ? cols : kind === 'slr' ? [...follow!.get(p.lhs)!] : it.look;
      on.forEach((t) => put(t, { kind: 'reduce', prod: it.prod }));
    }
    return row;
  });
}

export const actionText = (a: LrAction): string =>
  a.kind === 'shift' ? `s${a.to}` : a.kind === 'reduce' ? `r${a.prod}` : 'acc';

export const itemText = (g: Grammar, it: Item): string => {
  const p = g.prods[it.prod];
  const rhs = [...p.rhs.slice(0, it.dot), '•', ...p.rhs.slice(it.dot)].join(' ');
  return `${p.lhs} → ${rhs}${it.look.length ? `, ${it.look.join('/')}` : ''}`;
};

// ── Parse trees ────────────────────────────────────────────

export interface ParseNode {
  readonly id: number;
  readonly sym: string;
  readonly kids: readonly ParseNode[];
}

/**
 * Up to `limit` different parse trees of `tokens` from `start`, for grammars without ε-rules.
 * Used to show ambiguity; ids are numbered per tree.
 */
export function parseTrees(
  g: Grammar,
  tokens: readonly string[],
  limit = 2,
  start = g.start,
): ParseNode[] {
  interface Raw {
    sym: string;
    kids: Raw[];
  }
  const memo = new Map<string, Raw[]>();
  const busy = new Set<string>();
  const parse = (sym: string, i: number, j: number): Raw[] => {
    if (!isNt(g, sym)) return j === i + 1 && tokens[i] === sym ? [{ sym, kids: [] }] : [];
    const key = `${sym}:${i}:${j}`;
    const hit = memo.get(key);
    if (hit) return hit;
    if (busy.has(key)) return [];
    busy.add(key);
    const out: Raw[] = [];
    for (const p of g.prods.filter((q) => q.lhs === sym)) {
      if (!p.rhs.length || p.rhs.length > j - i) continue;
      const seqs = (k: number, from: number): Raw[][] => {
        if (k === p.rhs.length) return from === j ? [[]] : [];
        const res: Raw[][] = [];
        const left = p.rhs.length - k - 1;
        for (let to = from + 1; to <= j - left; to++)
          for (const first of parse(p.rhs[k], from, to)) {
            for (const rest of seqs(k + 1, to)) {
              res.push([first, ...rest]);
              if (res.length >= limit) return res;
            }
          }
        return res;
      };
      for (const kids of seqs(0, i)) {
        out.push({ sym, kids });
        if (out.length >= limit) break;
      }
      if (out.length >= limit) break;
    }
    busy.delete(key);
    memo.set(key, out);
    return out;
  };
  return parse(start, 0, tokens.length).map((raw) => {
    let id = 0;
    const number = (r: Raw): ParseNode => ({ id: id++, sym: r.sym, kids: r.kids.map(number) });
    return number(raw);
  });
}
