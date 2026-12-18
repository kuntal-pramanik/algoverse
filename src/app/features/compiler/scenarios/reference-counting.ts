import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { heapGraph, reachable } from './heap';

export type RcOp =
  | { readonly k: 'new' | 'drop'; readonly a: string; readonly text: string }
  | {
      readonly k: 'link' | 'unlink';
      readonly a: string;
      readonly b: string;
      readonly text: string;
    };

const NAME = /^[A-Za-z][A-Za-z0-9]?$/;
const MAX_OPS = 24;

export function parseOps(text: string | undefined): RcOp[] {
  const parts = (text ?? '')
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length)
    throw new InputError('List some steps, e.g. new A, new B, A>B, drop B, drop A.');
  if (parts.length > MAX_OPS) throw new InputError(`Keep it to at most ${MAX_OPS} steps.`);
  return parts.map((p) => {
    let m = /^(new|drop)\s+(\S+)$/i.exec(p);
    if (m) {
      if (!NAME.test(m[2]))
        throw new InputError(`"${m[2]}" is not an object name: one or two letters or digits.`);
      return { k: m[1].toLowerCase() as 'new' | 'drop', a: m[2], text: p };
    }
    m = /^(\S+?)\s*(->|>|!>|-\/>|x>)\s*(\S+)$/.exec(p);
    if (m && NAME.test(m[1]) && NAME.test(m[3]))
      return {
        k: m[2] === '!>' || m[2] === '-/>' || m[2] === 'x>' ? 'unlink' : 'link',
        a: m[1],
        b: m[3],
        text: p,
      };
    throw new InputError(
      `"${p}" is not a step. Use new A, drop A, A>B (A points to B) or A!>B (A stops pointing to B).`,
    );
  });
}

export interface RcHeap {
  readonly objects: string[];
  readonly refs: Map<string, string[]>;
  readonly count: Map<string, number>;
  readonly vars: string[];
  readonly freed: Set<string>;
}

const emptyHeap = (): RcHeap => ({
  objects: [],
  refs: new Map(),
  count: new Map(),
  vars: [],
  freed: new Set(),
});

/** Runs the steps on `h`; `on` hears every change right after it happens, `start` each step. */
export function runRc(
  ops: readonly RcOp[],
  on: (note: string, line: number, focus: string) => void = () => undefined,
  h: RcHeap = emptyHeap(),
  start: (i: number) => void = () => undefined,
): RcHeap {
  const alive = (n: string, op: RcOp) => {
    if (!h.count.has(n) || h.freed.has(n))
      throw new InputError(
        `"${op.text}": ${n} ${h.freed.has(n) ? 'has been freed' : 'does not exist yet – use new ' + n + ' first'}.`,
      );
  };
  const dec = (n: string, why: string) => {
    const c = h.count.get(n)! - 1;
    h.count.set(n, c);
    if (c > 0) {
      on(
        `${why}: the count of ${n} drops to ${c}. Something still points to it, so it stays.`,
        2,
        n,
      );
      return;
    }
    on(
      `${why}: the count of ${n} drops to 0 – nothing points to it any more. Free it right away.`,
      3,
      n,
    );
    h.freed.add(n);
    const kids = h.refs.get(n)!;
    h.refs.set(n, []);
    for (const k of kids) dec(k, `Freeing ${n} removes its pointer to ${k}`);
  };
  for (const [i, op] of ops.entries()) {
    start(i);
    if (op.k === 'new') {
      if (h.count.has(op.a) && !h.freed.has(op.a))
        throw new InputError(`"${op.text}": ${op.a} already exists.`);
      if (!h.objects.includes(op.a)) h.objects.push(op.a);
      h.freed.delete(op.a);
      h.refs.set(op.a, []);
      h.count.set(op.a, 1);
      h.vars.push(op.a);
      on(`${op.text}: allocate ${op.a}; a variable holds it, so its count is 1.`, 0, op.a);
    } else if (op.k === 'drop') {
      alive(op.a, op);
      const i = h.vars.indexOf(op.a);
      if (i < 0) throw new InputError(`"${op.text}": no variable holds ${op.a} any more.`);
      h.vars.splice(i, 1);
      dec(op.a, `${op.text}: the variable lets go of ${op.a}`);
    } else if (op.k === 'link') {
      alive(op.a, op);
      alive(op.b, op);
      if (h.refs.get(op.a)!.includes(op.b))
        throw new InputError(`"${op.text}": ${op.a} already points to ${op.b}.`);
      h.refs.get(op.a)!.push(op.b);
      h.count.set(op.b, h.count.get(op.b)! + 1);
      on(
        `${op.text}: ${op.a} now points to ${op.b}, so the count of ${op.b} goes up to ${h.count.get(op.b)}.`,
        1,
        op.b,
      );
    } else if (op.k === 'unlink') {
      alive(op.a, op);
      const list = h.refs.get(op.a)!;
      if (!list.includes(op.b))
        throw new InputError(`"${op.text}": ${op.a} does not point to ${op.b}.`);
      list.splice(list.indexOf(op.b), 1);
      dec(op.b, `${op.text}: ${op.a} stops pointing to ${op.b}`);
    }
  }
  return h;
}

/** Objects with a count above 0 that no variable can reach: leaked by a cycle. */
export function leaked(h: RcHeap): string[] {
  const live = h.objects.filter((n) => !h.freed.has(n));
  const heap = { objects: live, refs: h.refs, roots: [...new Set(h.vars)] };
  const r = reachable(heap);
  return live.filter((n) => !r.has(n));
}

const DEFAULT =
  'new A, new B, new C, A>B, B>C, drop B, drop C, drop A, new D, new E, D>E, E>D, drop D, drop E';

export const REFERENCE_COUNTING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'reference-counting',
  legend: [
    { state: 'active', label: 'Count just changed' },
    { state: 'removed', label: 'Freed' },
    { state: 'swap', label: 'Leaked: unreachable but count > 0' },
  ],
  help: 'Steps separated by commas: new A (a variable holds a new object A), drop A (the variable lets go), A>B (A starts pointing to B), A!>B (A stops pointing to B). At most 24 steps.',
  fields: [{ id: 'ops', label: 'Steps', kind: 'text', default: DEFAULT }],
  examples: [
    {
      label: 'A chain freed in a cascade',
      values: { ops: 'new A, new B, new C, A>B, B>C, drop C, drop B, drop A' },
    },
    { label: 'A cycle that leaks', values: { ops: 'new A, new B, A>B, B>A, drop A, drop B' } },
    {
      label: 'Breaking the cycle by hand',
      values: { ops: 'new A, new B, A>B, B>A, B!>A, drop A, drop B' },
    },
  ],
  code: () => [
    'new: the object starts with count 1 (one variable holds it)',
    'a new pointer to X: count(X) + 1',
    'a pointer to X goes away: count(X) − 1',
    '  count reaches 0: free X now, and remove every pointer X holds (it may cascade)',
    'done: a cycle keeps its counts above 0 – it is never freed',
  ],
  random: (rand) => {
    const names = ['A', 'B', 'C', 'D'];
    const ops = names.map((n) => `new ${n}`);
    for (let i = 0; i < 4; i++) {
      const a = names[Math.floor(rand() * 4)];
      const b = names[Math.floor(rand() * 4)];
      if (!ops.includes(`${a}>${b}`)) ops.push(`${a}>${b}`);
    }
    names.forEach((n) => ops.push(`drop ${n}`));
    return { ops: ops.join(', ') };
  },
  run: (v) => {
    const ops = parseOps(v['ops']);
    runRc(ops); // validates before any frame is recorded
    const h = emptyHeap();
    let step = -1;
    let focus = '';
    let leak: string[] = [];
    const t = new SceneTracer(() => {
      const live = h.objects.filter((n) => !h.freed.has(n));
      return {
        chips: [
          { label: 'objects', value: live.length },
          { label: 'freed', value: h.freed.size },
        ],
        panels: [
          cellsPanel(
            'steps',
            ops.map((o) => o.text),
            Object.fromEntries(
              ops.map((_, i) => [i, i === step ? 'active' : i < step ? 'muted' : undefined]),
            ),
          ),
          ...(h.objects.length
            ? [
                heapGraph(
                  'objects (count under each)',
                  { objects: h.objects, refs: h.refs, roots: [...new Set(h.vars)] },
                  (n) => ({
                    state:
                      n === focus
                        ? h.freed.has(n)
                          ? 'removed'
                          : 'active'
                        : leak.includes(n)
                          ? 'swap'
                          : undefined,
                    sub: `count ${h.count.get(n)}`,
                  }),
                  undefined,
                  new Set([...h.freed].filter((n) => n !== focus)),
                ),
              ]
            : []),
        ],
      };
    });
    const vars = () => ({ variables: [...new Set(h.vars)].join(' ') || '–' });

    t.snap(
      'Goal: free each object the moment the last pointer to it disappears. Every object carries a count of the pointers to it. Unlike a tracing collector, there is no pause – but there is one thing it can never free.',
      -1,
      vars(),
    );
    runRc(
      ops,
      (note, line, f) => {
        focus = f;
        t.snap(note, line, vars());
      },
      h,
      (i) => (step = i),
    );
    focus = '';
    step = ops.length;
    leak = leaked(h);
    return t.finish(
      leak.length
        ? `${leak.join(', ')} can no longer be reached from any variable, yet ${leak.length > 1 ? 'their counts are' : 'its count is'} above 0 – the objects in the cycle point to each other. Reference counting leaks them. Fixes: weak pointers for back links, or a backup cycle collector (as Python has).`
        : `Every object nobody holds has been freed, ${plural(h.freed.size, 'object')} in all – each at the exact moment its count reached 0.`,
      4,
      { freed: h.freed.size, leaked: leak.length },
    );
  },
};
