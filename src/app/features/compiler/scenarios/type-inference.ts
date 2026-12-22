import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { forestPanel, TreeNode } from './forest';

// ── A tiny functional language ─────────────────────────────

export type Term =
  | { readonly k: 'num'; readonly v: number; readonly id: number }
  | { readonly k: 'bool'; readonly v: boolean; readonly id: number }
  | { readonly k: 'var'; readonly name: string; readonly id: number }
  | { readonly k: 'fun'; readonly x: string; readonly body: Term; readonly id: number }
  | { readonly k: 'app'; readonly f: Term; readonly a: Term; readonly id: number }
  | {
      readonly k: 'let';
      readonly x: string;
      readonly e: Term;
      readonly body: Term;
      readonly id: number;
    }
  | { readonly k: 'if'; readonly c: Term; readonly a: Term; readonly b: Term; readonly id: number }
  | {
      readonly k: 'op';
      readonly op: string;
      readonly l: Term;
      readonly r: Term;
      readonly id: number;
    };

const KEYWORDS = ['fun', 'let', 'in', 'if', 'then', 'else', 'true', 'false'];

export function parseTerm(text: string | undefined): Term {
  const src = (text ?? '').trim();
  if (!src) throw new InputError('Type an expression first, e.g. fun x -> x + 1.');
  if (src.length > 120) throw new InputError('Keep the expression to at most 120 characters.');
  const toks: string[] = [];
  const re = /\s*(->|==|\d+|[A-Za-z_]\w*|[()+\-*<=])/y;
  let p = 0;
  while (p < src.length) {
    if (/\s/.test(src[p])) {
      p++;
      continue;
    }
    re.lastIndex = p;
    const m = re.exec(src);
    if (!m) throw new InputError(`"${src[p]}" cannot be used here.`);
    toks.push(m[1]);
    p = re.lastIndex;
  }
  let i = 0;
  let ids = 0;
  const peek = () => toks[i];
  const expect = (t: string) => {
    if (toks[i] !== t)
      throw new InputError(`"${t}" expected, but found ${toks[i] ? `"${toks[i]}"` : 'the end'}.`);
    i++;
  };
  const name = () => {
    const t = toks[i];
    if (!t || !/^[A-Za-z_]/.test(t) || KEYWORDS.includes(t))
      throw new InputError(`A name expected, but found ${t ? `"${t}"` : 'the end'}.`);
    i++;
    return t;
  };
  const expr = (): Term => {
    const t = peek();
    if (t === 'fun') {
      i++;
      const x = name();
      expect('->');
      return { k: 'fun', x, body: expr(), id: ids++ };
    }
    if (t === 'let') {
      i++;
      const x = name();
      expect('=');
      const e = expr();
      expect('in');
      return { k: 'let', x, e, body: expr(), id: ids++ };
    }
    if (t === 'if') {
      i++;
      const c = expr();
      expect('then');
      const a = expr();
      expect('else');
      return { k: 'if', c, a, b: expr(), id: ids++ };
    }
    return compare();
  };
  const compare = (): Term => {
    let l = sum();
    while (peek() === '==' || peek() === '<') {
      const op = toks[i++];
      l = { k: 'op', op, l, r: sum(), id: ids++ };
    }
    return l;
  };
  const sum = (): Term => {
    let l = product();
    while (peek() === '+' || peek() === '-') {
      const op = toks[i++];
      l = { k: 'op', op, l, r: product(), id: ids++ };
    }
    return l;
  };
  const product = (): Term => {
    let l = app();
    while (peek() === '*') {
      i++;
      l = { k: 'op', op: '*', l, r: app(), id: ids++ };
    }
    return l;
  };
  const startsAtom = (t: string | undefined) =>
    t !== undefined &&
    (t === '(' || /^\d/.test(t) || (/^[A-Za-z_]/.test(t) && !['in', 'then', 'else'].includes(t)));
  const app = (): Term => {
    let f = atom();
    while (startsAtom(peek()) && !['fun', 'let', 'if'].includes(peek()!))
      f = { k: 'app', f, a: atom(), id: ids++ };
    return f;
  };
  const atom = (): Term => {
    const t = peek();
    if (t === '(') {
      i++;
      const e = expr();
      expect(')');
      return e;
    }
    if (t !== undefined && /^\d/.test(t)) {
      i++;
      return { k: 'num', v: Number(t), id: ids++ };
    }
    if (t === 'true' || t === 'false') {
      i++;
      return { k: 'bool', v: t === 'true', id: ids++ };
    }
    if (t === 'fun' || t === 'let' || t === 'if') return expr();
    return { k: 'var', name: name(), id: ids++ };
  };
  const out = expr();
  if (i < toks.length) throw new InputError(`"${toks[i]}" is left over at the end.`);
  if (ids > 30) throw new InputError('Please keep the expression smaller (at most 30 parts).');
  return out;
}

// ── Types and unification ──────────────────────────────────

export type Ty =
  | { readonly k: 'tv'; readonly n: number }
  | { readonly k: 'con'; readonly name: 'int' | 'bool' }
  | { readonly k: 'fn'; readonly a: Ty; readonly b: Ty };

const INT: Ty = { k: 'con', name: 'int' };
const BOOL: Ty = { k: 'con', name: 'bool' };
const fn = (a: Ty, b: Ty): Ty => ({ k: 'fn', a, b });

export function tyText(t: Ty, inner = false): string {
  if (t.k === 'tv') return `t${t.n}`;
  if (t.k === 'con') return t.name;
  const s = `${tyText(t.a, true)} → ${tyText(t.b)}`;
  return inner ? `(${s})` : s;
}

interface Scheme {
  readonly vars: readonly number[];
  readonly ty: Ty;
}

class TypeClash extends Error {}

const SAMPLES = [
  'let id = fun x -> x in if id true then id 1 else 2',
  'fun f -> fun x -> f (f x)',
  'fun x -> x + 1',
  'let twice = fun f -> fun x -> f (f x) in twice (fun n -> n * 2) 5',
  'fun x -> x x',
  'fun x -> if x then 1 else x',
];

const termLabel = (e: Term): string => {
  switch (e.k) {
    case 'num':
      return String(e.v);
    case 'bool':
      return String(e.v);
    case 'var':
      return e.name;
    case 'fun':
      return `fun ${e.x}`;
    case 'app':
      return 'apply';
    case 'let':
      return `let ${e.x}`;
    case 'if':
      return 'if';
    case 'op':
      return e.op;
  }
};
const termKids = (e: Term): Term[] =>
  e.k === 'fun'
    ? [e.body]
    : e.k === 'app'
      ? [e.f, e.a]
      : e.k === 'let'
        ? [e.e, e.body]
        : e.k === 'if'
          ? [e.c, e.a, e.b]
          : e.k === 'op'
            ? [e.l, e.r]
            : [];

export const TYPE_INFERENCE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'type-inference',
  legend: [
    { state: 'active', label: 'Being inferred' },
    { state: 'compare', label: 'Unified now' },
    { state: 'found', label: 'Type known' },
    { state: 'removed', label: 'Type error' },
  ],
  help: 'A small functional language without type annotations: fun x -> e, application f x, let x = e in e, if c then a else b, numbers, true/false, + − * == <. The checker finds the most general type itself.',
  fields: [{ id: 'term', label: 'Expression', kind: 'text', default: SAMPLES[0] }],
  examples: [
    { label: 'Apply twice', values: { term: SAMPLES[1] } },
    { label: 'Polymorphic let', values: { term: SAMPLES[3] } },
    { label: 'Infinite type', values: { term: SAMPLES[4] } },
    { label: 'Clash', values: { term: SAMPLES[5] } },
  ],
  code: () => [
    'number → int;  true/false → bool;  a name → a fresh copy of its type scheme',
    'fun x -> e: x gets a new type variable α; the result is α → (type of e)',
    'f a: infer f and a, new variable β; unify type(f) = type(a) → β; the result is β',
    'let x = e in b: infer e, generalise the variables that are free nowhere else, then infer b',
    'if, + − *, == <: unify each part with what the operator needs',
    'unify: a variable becomes the other type (unless it occurs inside it); arrows: unify both sides',
    'the type of the whole expression, with every variable replaced by what it stands for',
  ],
  random: (rand) => ({ term: SAMPLES[Math.floor(rand() * 4)] }),
  run: (v) => {
    const term = parseTerm(v['term']);
    const subst = new Map<number, Ty>();
    let next = 1;
    const fresh = (): Ty => ({ k: 'tv', n: next++ });
    const resolve = (t: Ty): Ty => {
      if (t.k === 'tv') {
        const s = subst.get(t.n);
        return s ? resolve(s) : t;
      }
      return t.k === 'fn' ? fn(resolve(t.a), resolve(t.b)) : t;
    };
    const occurs = (n: number, t: Ty): boolean => {
      const r = resolve(t);
      return r.k === 'tv' ? r.n === n : r.k === 'fn' ? occurs(n, r.a) || occurs(n, r.b) : false;
    };
    const free = (t: Ty, out = new Set<number>()): Set<number> => {
      const r = resolve(t);
      if (r.k === 'tv') out.add(r.n);
      else if (r.k === 'fn') {
        free(r.a, out);
        free(r.b, out);
      }
      return out;
    };

    const types = new Map<number, Ty>();
    const done = new Set<number>();
    let focus: number | null = null;
    let unified: number[] = [];
    let failed: number | null = null;
    let equation = '';
    const t = new SceneTracer(() => {
      const draw = (e: Term): TreeNode => ({
        id: e.id,
        label: termLabel(e),
        sub: types.has(e.id) ? tyText(resolve(types.get(e.id)!)) : undefined,
        kids: termKids(e).map(draw),
      });
      const bound = [...subst.keys()].sort((a, b) => a - b);
      return {
        chips: [{ label: 'unifying', value: equation || '–' }],
        panels: [
          forestPanel('syntax tree with types', [draw(term)], (n) =>
            n.id === failed
              ? 'removed'
              : n.id === focus
                ? 'active'
                : unified.includes(n.id as number)
                  ? 'compare'
                  : done.has(n.id as number)
                    ? 'found'
                    : undefined,
          ),
          matrixPanel(
            'substitution (what each type variable stands for)',
            bound.length ? bound.map((n) => [tyText(resolve(subst.get(n)!))]) : [['nothing yet']],
            (r) => (bound[r] !== undefined && unified.includes(-bound[r]) ? 'new' : undefined),
            { rows: bound.length ? bound.map((n) => `t${n}`) : ['–'], cellSize: 150 },
          ),
        ],
      };
    });
    const vars = () => ({ 'type variables': next - 1, solved: subst.size });

    const unify = (a: Ty, b: Ty, nodes: number[], why: string, line: number): void => {
      const ra = resolve(a);
      const rb = resolve(b);
      equation = `${tyText(ra)} = ${tyText(rb)}`;
      unified = nodes;
      const go = (x: Ty, y: Ty): void => {
        x = resolve(x);
        y = resolve(y);
        if (x.k === 'tv' && y.k === 'tv' && x.n === y.n) return;
        if (x.k === 'tv' || y.k === 'tv') {
          const [v, other] =
            x.k === 'tv' ? [x as { k: 'tv'; n: number }, y] : [y as { k: 'tv'; n: number }, x];
          if (occurs(v.n, other))
            throw new TypeClash(
              `t${v.n} would have to equal ${tyText(other)}, which contains t${v.n} itself – an infinite type`,
            );
          subst.set(v.n, other);
          unified = [...unified, -v.n];
          return;
        }
        if (x.k === 'con' && y.k === 'con') {
          if (x.name !== y.name) throw new TypeClash(`${x.name} cannot be ${y.name}`);
          return;
        }
        if (x.k === 'fn' && y.k === 'fn') {
          go(x.a, y.a);
          go(x.b, y.b);
          return;
        }
        throw new TypeClash(`a function type cannot be ${x.k === 'fn' ? tyText(y) : tyText(x)}`);
      };
      go(ra, rb);
      t.snap(
        `${why}: unify ${tyText(ra)} = ${tyText(rb)}${subst.size ? ` → ${tyText(resolve(a))}` : ''}.`,
        line,
        vars(),
      );
      equation = '';
      unified = [];
    };

    const infer = (env: ReadonlyMap<string, Scheme>, e: Term): Ty => {
      focus = e.id;
      let ty: Ty;
      switch (e.k) {
        case 'num':
        case 'bool':
          ty = e.k === 'num' ? INT : BOOL;
          break;
        case 'var': {
          const s = env.get(e.name);
          if (!s) {
            failed = e.id;
            throw new TypeClash(`"${e.name}" is not defined`);
          }
          const copy = new Map(s.vars.map((n) => [n, fresh()]));
          const inst = (x: Ty): Ty => {
            const r = resolve(x);
            return r.k === 'tv'
              ? (copy.get(r.n) ?? r)
              : r.k === 'fn'
                ? fn(inst(r.a), inst(r.b))
                : r;
          };
          ty = inst(s.ty);
          types.set(e.id, ty);
          t.snap(
            s.vars.length
              ? `"${e.name}" has the scheme ∀${s.vars.map((n) => `t${n}`).join(' ')}. ${tyText(resolve(s.ty))}; this use gets a fresh copy: ${tyText(ty)}.`
              : `"${e.name}" has type ${tyText(resolve(s.ty))}.`,
            0,
            vars(),
          );
          done.add(e.id);
          return ty;
        }
        case 'fun': {
          const a = fresh();
          t.snap(
            `fun ${e.x}: nothing is known about ${e.x} yet, so it gets the new type variable ${tyText(a)}.`,
            1,
            vars(),
          );
          const body = infer(new Map([...env, [e.x, { vars: [], ty: a }]]), e.body);
          ty = fn(a, body);
          focus = e.id;
          types.set(e.id, ty);
          t.snap(`So fun ${e.x} -> … has type ${tyText(resolve(ty))}.`, 1, vars());
          done.add(e.id);
          return ty;
        }
        case 'app': {
          const tf = infer(env, e.f);
          const ta = infer(env, e.a);
          const r = fresh();
          focus = e.id;
          types.set(e.id, r);
          try {
            unify(
              tf,
              fn(ta, r),
              [e.f.id, e.a.id],
              `Applying a function: its type must be (argument) → (new result ${tyText(r)})`,
              2,
            );
          } catch (x) {
            failed = e.id;
            throw x;
          }
          done.add(e.id);
          return r;
        }
        case 'let': {
          const te = infer(env, e.e);
          const inEnv = new Set<number>();
          env.forEach((s) => free(s.ty).forEach((n) => !s.vars.includes(n) && inEnv.add(n)));
          const general = [...free(te)].filter((n) => !inEnv.has(n));
          focus = e.id;
          t.snap(
            general.length
              ? `let ${e.x}: its type ${tyText(resolve(te))} has the variables ${general.map((n) => `t${n}`).join(', ')}, which nothing else depends on – generalise: ${e.x} works for every type there (it is polymorphic).`
              : `let ${e.x}: its type is ${tyText(resolve(te))}, with nothing to generalise.`,
            3,
            vars(),
          );
          ty = infer(new Map([...env, [e.x, { vars: general, ty: te }]]), e.body);
          focus = e.id;
          break;
        }
        case 'if': {
          const tc = infer(env, e.c);
          try {
            focus = e.id;
            unify(tc, BOOL, [e.c.id], 'The condition of if must be bool', 4);
            const ta = infer(env, e.a);
            const tb = infer(env, e.b);
            focus = e.id;
            unify(ta, tb, [e.a.id, e.b.id], 'Both branches of if must have the same type', 4);
            ty = ta;
          } catch (x) {
            failed ??= e.id;
            throw x;
          }
          break;
        }
        case 'op': {
          const tl = infer(env, e.l);
          const tr = infer(env, e.r);
          focus = e.id;
          try {
            unify(tl, INT, [e.l.id], `${e.op} needs int on the left`, 4);
            unify(tr, INT, [e.r.id], `${e.op} needs int on the right`, 4);
          } catch (x) {
            failed = e.id;
            throw x;
          }
          ty = e.op === '==' || e.op === '<' ? BOOL : INT;
          break;
        }
      }
      types.set(e.id, ty);
      done.add(e.id);
      return ty;
    };

    t.snap(
      'Goal: find the type of every part of the expression without a single type annotation (Hindley–Milner inference). Unknown types become type variables t1, t2, …; every use of a value adds an equation, and unification solves the equations step by step.',
      -1,
      vars(),
    );
    try {
      const ty = infer(new Map(), term);
      focus = null;
      const final = resolve(ty);
      return t.finish(
        `The expression has type ${tyText(final)}.${free(final).size ? ` The variables left in it can be any type – the expression is polymorphic.` : ''} ${plural(next - 1, 'type variable')} were used, ${subst.size} of them solved.`,
        6,
        { type: tyText(final) },
      );
    } catch (x) {
      if (!(x instanceof TypeClash)) throw x;
      equation = '';
      unified = [];
      return t.finish(`Type error: ${x.message}. No type fits, so the program is rejected.`, 5, {
        type: 'error',
      });
    }
  },
};
