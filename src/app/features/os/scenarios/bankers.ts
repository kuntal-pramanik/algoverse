import { AlgorithmScenario, ScenarioField } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel } from '../../../ui/scene-view/scene';

const LETTERS = 'ABCD';
const field = (id: string, label: string, value: string): ScenarioField => ({
  id,
  label,
  kind: 'text',
  default: value,
});

function parseRows(text: string | undefined, what: string): number[][] {
  const rows = (text ?? '').split(';').filter((r) => r.trim());
  if (!rows.length)
    throw new InputError(`Enter ${what}: one group per process, e.g. 0 1 0; 2 0 0.`);
  if (rows.length > 6) throw new InputError('Please use at most 6 processes.');
  return rows.map((r) => parseInts(r, { what, maxCount: 4, lo: 0, hi: 20 }));
}

const minus = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x - b[i]);
const plus = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x + b[i]);
const fits = (a: readonly number[], b: readonly number[]) => a.every((x, i) => x <= b[i]);
const show = (a: readonly number[]) => `(${a.join(', ')})`;

export const BANKERS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'bankers-algorithm',
  legend: [
    { state: 'compare', label: 'Being checked' },
    { state: 'found', label: 'Can finish' },
    { state: 'removed', label: 'Needs too much' },
    { state: 'new', label: 'Given back / granted' },
  ],
  help: 'Separate processes by ";" and the resource kinds by spaces. The first process is P0. A request looks like "1: 1 0 2" (P1 wants one A and two C); leave it empty to check only the current state.',
  fields: [
    field('alloc', 'They have', '0 1 0; 2 0 0; 3 0 2; 2 1 1; 0 0 2'),
    field('max', 'They may need at most', '7 5 3; 3 2 2; 9 0 2; 2 2 2; 4 3 3'),
    field('free', 'Free in the bank', '3 3 2'),
    field('request', 'Request (process: amounts)', ''),
  ],
  examples: [
    { label: 'P1 asks for 1 0 2: granted', values: { request: '1: 1 0 2' } },
    { label: 'P0 asks for 0 3 2: refused', values: { request: '0: 0 3 2' } },
    {
      label: 'Unsafe from the start',
      values: { alloc: '5; 2; 2', max: '10; 4; 9', free: '2', request: '' },
    },
  ],
  code: () => [
    'need[p] ← max[p] − has[p]',
    'request r of p: if r > need[p] or r > free: refuse',
    '  pretend: free ← free − r; has[p] ← has[p] + r',
    'work ← free',
    'repeat: find an unfinished p with need[p] ≤ work',
    '  work ← work + has[p]; p is finished',
    'safe if everybody could finish, else unsafe',
  ],
  random: (rand) => {
    const row = (lo: number, hi: number) =>
      Array.from({ length: 3 }, () => randomInt(rand, lo, hi));
    const alloc = Array.from({ length: 4 }, () => row(0, 2));
    const text = (m: readonly (readonly number[])[]) => m.map((r) => r.join(' ')).join('; ');
    return {
      alloc: text(alloc),
      max: text(alloc.map((r) => plus(r, row(0, 4)))),
      free: row(1, 3).join(' '),
      request: '',
    };
  },
  run: (v) => {
    const has = parseRows(v['alloc'], 'what the processes have');
    const max = parseRows(v['max'], 'the largest needs');
    let free: readonly number[] = parseInts(v['free'], {
      what: 'free resources',
      maxCount: 4,
      lo: 0,
      hi: 50,
    });
    const m = free.length;
    const n = has.length;
    if (max.length !== n)
      throw new InputError(
        `There are ${n} processes in the first list but ${max.length} in the second.`,
      );
    if ([...has, ...max].some((r) => r.length !== m))
      throw new InputError(`Every process needs ${m} numbers, one for each kind of resource.`);
    const over = has.findIndex((r, p) => !fits(r, max[p]));
    if (over >= 0) throw new InputError(`P${over} has more than it said it would ever need.`);
    let request: { readonly p: number; readonly r: readonly number[] } | null = null;
    const text = (v['request'] ?? '').trim();
    if (text) {
      const [, who, what] = /^P?(\d+)\s*:(.+)$/i.exec(text) ?? [];
      const p = Number(who);
      if (what === undefined || p >= n)
        throw new InputError(`Write a request like "1: 1 0 2", with a process from 0 to ${n - 1}.`);
      const r = parseInts(what, { what: 'requested resources', maxCount: 4, lo: 0, hi: 20 });
      if (r.length !== m) throw new InputError(`The request needs ${m} numbers.`);
      request = { p, r };
    }

    let work: readonly number[] = free;
    const finished: number[] = [];
    let row = -1;
    let colour: VisualState = 'compare';
    let given = false;
    const need = (p: number) => minus(max[p], has[p]);
    const kinds = [...LETTERS.slice(0, m)];
    const names = has.map((_, p) => `P${p}`);
    const table = (label: string, values: readonly (readonly number[])[]) =>
      matrixPanel(
        label,
        values,
        (r) => (r === row ? colour : finished.includes(r) ? 'found' : undefined),
        {
          rows: names,
          cols: kinds,
          cellSize: 40,
        },
      );
    const t = new SceneTracer(() => ({
      chips: [{ label: 'safe order', value: finished.map((p) => `P${p}`).join(' → ') || '–' }],
      panels: [
        {
          kind: 'cells',
          label: 'free (work)',
          cells: work.map((x, i) => ({
            id: i,
            value: x,
            caption: kinds[i],
            state: given ? 'new' : 'default',
          })),
        },
        table(
          'still needed = max − has',
          has.map((_, p) => need(p)),
        ),
        table('has', has),
      ],
    }));
    const vars = () => ({ work: work.join(' '), finished: finished.length });
    t.snap(
      'Goal: lend resources like a careful bank. A state is safe if there is some order in which every process can get all it may still need, finish, and give everything back. The bank never leaves the safe states, so a deadlock cannot happen.',
      -1,
      vars(),
    );
    t.snap(
      `First calculate what everybody may still ask for: need = max − has. For P0: ${show(max[0])} − ${show(has[0])} = ${show(need(0))}.`,
      0,
      vars(),
    );
    if (request) {
      const { p, r } = request;
      row = p;
      const tooMuch = !fits(r, need(p));
      if (tooMuch || !fits(r, free)) {
        colour = 'removed';
        return t.finish(
          tooMuch
            ? `P${p} asks for ${show(r)}, but may need only ${show(need(p))} more. That breaks its promise, so the request is refused.`
            : `P${p} asks for ${show(r)}, but only ${show(free)} is free. P${p} has to wait.`,
          1,
          { granted: false, safe: 'not checked' },
        );
      }
      t.snap(
        `P${p} asks for ${show(r)}. That is within its need ${show(need(p))} and the free ${show(free)}.`,
        1,
        vars(),
      );
      free = minus(free, r);
      has[p] = plus(has[p], r);
      work = free;
      colour = 'new';
      t.snap(
        `Pretend to say yes: free becomes ${show(free)} and P${p} has ${show(has[p])}. Is that still safe?`,
        2,
        vars(),
      );
    }
    row = -1;
    t.snap(`Start with what is free: work = ${show(work)}.`, 3, vars());
    let progress = true;
    while (progress && finished.length < n) {
      progress = false;
      for (let p = 0; p < n; p++) {
        if (finished.includes(p)) continue;
        row = p;
        const ok = fits(need(p), work);
        colour = ok ? 'compare' : 'removed';
        const short = kinds.filter((_, i) => need(p)[i] > work[i]).join(' and ');
        t.snap(
          ok
            ? `P${p} may need ${show(need(p))}, and ${show(work)} is there: enough. So P${p} can finish for sure.`
            : `P${p} may need ${show(need(p))}, but only ${show(work)} is there: not enough ${short}. Try the next one.`,
          4,
          vars(),
        );
        if (!ok) continue;
        const before = work;
        work = plus(work, has[p]);
        finished.push(p);
        progress = true;
        row = -1;
        given = true;
        t.snap(
          `P${p} finishes and gives back ${show(has[p])}: work = ${show(before)} + ${show(has[p])} = ${show(work)}.`,
          5,
          vars(),
        );
        given = false;
      }
    }
    row = -1;
    const safe = finished.length === n;
    const order = finished.map((p) => `P${p}`).join(' → ');
    const rest = names.filter((_, p) => !finished.includes(p)).join(', ');
    return t.finish(
      safe
        ? `The state is safe: ${order} is an order in which everybody can finish.${request ? ` So the request of P${request.p} is granted.` : ''}`
        : `The state is unsafe: ${rest} might all ask for more than is there. That is not yet a deadlock, but one can follow.${request ? ` So the request of P${request.p} is refused and it has to wait, although the resources are free.` : ''}`,
      6,
      { safe, order: order || '–', ...(request ? { granted: safe } : {}) },
    );
  },
};
