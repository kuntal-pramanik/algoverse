import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Box, Message, clusterPanel } from './cluster';

type Type = 'g' | 'pn' | 'orset';

const NAMES = ['A', 'B', 'C'];
const MAX_OPS = 12;
const MAX_MERGES = 9;
const SPOTS = [
  { x: 0, y: -90 },
  { x: -150, y: 70 },
  { x: 150, y: 70 },
];

const CODE: Record<Type, readonly string[]> = {
  g: [
    'every replica keeps one slot per replica, all 0',
    'increment on replica r: slot[r] += n (only its own slot)',
    'value = sum of all slots',
    'merge(a → b): slot[i] = max(a.slot[i], b.slot[i]) for every i',
    'max is order-free and repeatable: all replicas end equal',
  ],
  pn: [
    'every replica keeps two G-counters: P (adds) and N (subtracts)',
    'add n on replica r: P[r] += n;  subtract n: N[r] += n',
    'value = sum(P) − sum(N)',
    'merge(a → b): P[i], N[i] = max of both, for every i',
    'max is order-free and repeatable: all replicas end equal',
  ],
  orset: [
    'every replica keeps adds {(item, tag)} and removed tags',
    'add x on r: new unique tag, adds += (x, tag)',
    'remove x on r: mark every tag of x that r has seen as removed',
    'merge(a → b): adds = union, removed = union',
    'x is in the set if one of its tags is not removed (add wins)',
  ],
};

interface Op {
  readonly r: number;
  readonly text: string;
  readonly delta?: number;
  readonly add?: string;
  readonly remove?: string;
}

export const CRDT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'crdt',
  legend: [
    { state: 'active', label: 'Replica changing / merge on its way' },
    { state: 'visited', label: 'Entry changed by this step' },
    { state: 'sorted', label: 'Item in the set / replicas agree' },
    { state: 'removed', label: 'Removed tag (tombstone)' },
    { state: 'swap', label: 'Naive copy lost an update' },
  ],
  fields: [
    {
      id: 'type',
      label: 'Type',
      kind: 'choice',
      default: 'pn',
      options: [
        { id: 'g', label: 'G-counter' },
        { id: 'pn', label: 'PN-counter' },
        { id: 'orset', label: 'OR-set' },
      ],
    },
    { id: 'replicas', label: 'Replicas', kind: 'number', default: '3', min: 2, max: 3 },
    {
      id: 'counter',
      label: 'Counter updates (A +5, B -2 …)',
      kind: 'text',
      default: 'A +5, B +3, A -2, C +4, B -1',
    },
    {
      id: 'set',
      label: 'Set updates (A add milk, B remove milk …)',
      kind: 'text',
      default: 'A add milk, B add eggs, B add milk, A remove milk, C add tea',
    },
    {
      id: 'merges',
      label: 'Merges (A>B = A sends its state to B)',
      kind: 'text',
      default: 'A>B, B>C, C>A, A>B',
    },
  ],
  examples: [
    {
      label: 'Two replicas, G-counter',
      values: { type: 'g', replicas: '2', counter: 'A +2, B +3, A +1, B +4', merges: 'B>A, A>B' },
    },
    {
      label: 'OR-set: add wins',
      values: {
        type: 'orset',
        replicas: '2',
        set: 'A add pen, B add cup, A remove pen, B add pen',
        merges: 'A>B, B>A',
      },
    },
  ],
  help: 'While the network is down, each replica takes its own updates. Then the merges run in the order given: "A>B" sends A\'s whole state to B, which merges it. The naive copy just keeps the newest value (last writer wins).',
  code: (v) => CODE[typeOf(v['type'])],
  random: (rand, v) => {
    const k = randomInt(rand, 2, 3);
    const rep = () => NAMES[randomInt(rand, 0, k - 1)];
    const items = ['pen', 'cup', 'tea'];
    const count = randomInt(rand, 3, 8);
    const pairs: string[] = [];
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) if (i !== j) pairs.push(`${NAMES[i]}>${NAMES[j]}`);
    return {
      ...v,
      type: (['g', 'pn', 'orset'] as const)[randomInt(rand, 0, 2)],
      replicas: String(k),
      counter: Array.from(
        { length: count },
        () => `${rep()} ${rand() < 0.3 ? '-' : '+'}${randomInt(rand, 1, 9)}`,
      ).join(', '),
      set: Array.from(
        { length: count },
        () => `${rep()} ${rand() < 0.35 ? 'remove' : 'add'} ${items[randomInt(rand, 0, 2)]}`,
      ).join(', '),
      merges: Array.from(
        { length: randomInt(rand, 2, 6) },
        () => pairs[randomInt(rand, 0, pairs.length - 1)],
      ).join(', '),
    };
  },
  run: (v) => {
    const type = typeOf(v['type']);
    const k = Number(v['replicas']) === 2 ? 2 : 3;
    if (!/^\s*[23]\s*$/.test(v['replicas'] ?? '')) throw new InputError('Choose 2 or 3 replicas.');
    const names = NAMES.slice(0, k);
    const replica = (letter: string, where: string): number => {
      const r = names.indexOf(letter.toUpperCase());
      if (r < 0)
        throw new InputError(
          `${where}: there is no replica ${letter.toUpperCase()} – use ${names.join(', ')}.`,
        );
      return r;
    };
    const counter = type !== 'orset';
    const text = parseText(
      v[counter ? 'counter' : 'set'],
      counter ? 'counter updates' : 'set updates',
      300,
    );
    const tokens = text
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length > MAX_OPS) throw new InputError(`Please use at most ${MAX_OPS} updates.`);
    const ops: Op[] = tokens.map((tok) => {
      if (counter) {
        const m = /^([a-z])\s*([+-])\s*(\d{1,2})$/i.exec(tok);
        if (!m) throw new InputError(`"${tok}" is not a counter update. Write e.g. A +5 or B -2.`);
        return {
          r: replica(m[1], `"${tok}"`),
          text: tok,
          delta: (m[2] === '-' ? -1 : 1) * Number(m[3]),
        };
      }
      const m = /^([a-z])\s+(add|remove|rm|del)\s+([a-z0-9]{1,6})$/i.exec(tok);
      if (!m)
        throw new InputError(
          `"${tok}" is not a set update. Write e.g. A add milk or B remove milk.`,
        );
      const item = m[3].toLowerCase();
      return /^add$/i.test(m[2])
        ? { r: replica(m[1], `"${tok}"`), text: tok, add: item }
        : { r: replica(m[1], `"${tok}"`), text: tok, remove: item };
    });
    const mtext = parseText(v['merges'], 'merges', 120);
    const merges = mtext
      .split(/[,;\s]+/)
      .filter(Boolean)
      .map((tok) => {
        const m = /^([a-z])\s*(?:>|->|→)\s*([a-z])$/i.exec(tok);
        if (!m) throw new InputError(`"${tok}" is not a merge. Write A>B: A sends its state to B.`);
        const a = replica(m[1], `"${tok}"`);
        const b = replica(m[2], `"${tok}"`);
        if (a === b) throw new InputError(`"${tok}": a replica cannot merge with itself.`);
        return [a, b] as const;
      });
    if (merges.length > MAX_MERGES)
      throw new InputError(`Please use at most ${MAX_MERGES} merges.`);

    // ---- CRDT state ----
    const P = names.map(() => names.map(() => 0));
    const N = names.map(() => names.map(() => 0));
    /** OR-set: per replica, tag → item, and removed tags. */
    const adds = names.map(() => new Map<string, string>());
    const removed = names.map(() => new Set<string>());
    const tagCount = names.map(() => 0);
    const allTags: string[] = [];
    // ---- naive copy: one value + the step it was written at ----
    const naive = names.map(() => ({ value: 0, set: [] as string[], at: 0 }));
    let truth = 0;
    let step = 0;
    let focus = -1;
    let hot = new Set<string>();
    let flying: Message[] = [];

    const items = (r: number): string[] =>
      [...new Set([...adds[r]].filter(([tag]) => !removed[r].has(tag)).map(([, x]) => x))].sort();
    const valueOf = (r: number): string =>
      counter
        ? String(P[r].reduce((s, x) => s + x, 0) - N[r].reduce((s, x) => s + x, 0))
        : `{${items(r).join(', ')}}`;
    const naiveOf = (r: number): string =>
      counter ? String(naive[r].value) : `{${[...naive[r].set].sort().join(', ')}}`;
    const agree = () => names.every((_, r) => valueOf(r) === valueOf(0));

    const t = new SceneTracer(() => {
      const boxes: Box[] = names.map((name, r) => ({
        id: name,
        ...SPOTS[r],
        label: `replica ${name}`,
        width: counter ? 110 : 150,
        sub: valueOf(r),
        badge: `naive ${naiveOf(r)}`,
        state: r === focus ? 'active' : agree() && step > ops.length ? 'sorted' : undefined,
      }));
      const state = counter
        ? matrixPanel(
            type === 'g'
              ? 'G-counter slots per replica'
              : 'P (adds) and N (subtracts) slots per replica',
            names.map((_, r) => (type === 'g' ? [...P[r]] : [...P[r], ...N[r]])),
            (r, c) => (hot.has(`${r}:${c}`) ? 'visited' : undefined),
            {
              rows: names.map((n) => `replica ${n}`),
              cols:
                type === 'g' ? names : [...names.map((n) => `P${n}`), ...names.map((n) => `N${n}`)],
            },
          )
        : matrixPanel(
            'OR-set: item per tag on each replica',
            names.map((_, r) =>
              allTags.length ? allTags.map((tag) => adds[r].get(tag) ?? '') : [''],
            ),
            (r, c) => {
              const tag = allTags[c];
              if (!tag || !adds[r].has(tag)) return 'muted';
              if (hot.has(`${r}:${c}`)) return 'visited';
              return removed[r].has(tag) ? 'removed' : 'sorted';
            },
            { rows: names.map((n) => `replica ${n}`), cols: allTags.length ? allTags : ['–'] },
          );
      return {
        chips: [
          { label: 'updates', value: `${Math.min(step, ops.length)} / ${ops.length}` },
          { label: 'merges', value: `${Math.max(0, step - ops.length)} / ${merges.length}` },
          { label: 'replicas agree', value: agree() ? 'yes' : 'no' },
          ...(counter ? [{ label: 'true total', value: truth }] : []),
        ],
        panels: [
          clusterPanel('replicas (below: CRDT value, badge: naive copy)', boxes, [], flying, 26),
          state,
          cellsPanel(
            'naive copy (last writer wins)',
            names.map((_, r) => naiveOf(r)),
            Object.fromEntries(
              names.map((_, r): [number, VisualState | undefined] => [
                r,
                counter && step > ops.length && naive[r].value !== truth ? 'swap' : undefined,
              ]),
            ),
            [],
            names.map((n) => `replica ${n}`),
          ),
        ],
      };
    });

    t.snap(
      `Goal: let ${k} replicas take updates while they cannot reach each other, and still end with the same ${counter ? 'count' : 'set'} once they exchange states – with no conflicts and no coordinator. A CRDT ${type === 'g' ? '(G-counter) gives every replica its own slot, so nobody overwrites anyone' : type === 'pn' ? '(PN-counter) keeps one G-counter for adds and one for subtracts' : '(observed-remove set) gives every add a unique tag, and a remove only deletes the tags it has seen'}. The naive copy beside it just keeps the newest value.`,
      0,
      { replicas: k, updates: ops.length, merges: merges.length },
    );
    for (const op of ops) {
      step++;
      focus = op.r;
      const me = names[op.r];
      hot = new Set();
      if (counter) {
        const d = op.delta ?? 0;
        if (type === 'g' && d < 0) {
          t.snap(
            `"${op.text}": a G-counter can only grow, so replica ${me} cannot subtract ${-d}. Skipped – that is exactly why the PN-counter exists.`,
            1,
            { update: op.text },
          );
          continue;
        }
        truth += d;
        if (d >= 0) {
          P[op.r][op.r] += d;
          hot.add(`${op.r}:${op.r}`);
        } else {
          N[op.r][op.r] += -d;
          hot.add(`${op.r}:${k + op.r}`);
        }
        naive[op.r] = { value: naive[op.r].value + d, set: [], at: step };
        t.snap(
          d >= 0
            ? `Replica ${me} adds ${d}: only its own slot changes, ${type === 'pn' ? 'P' : 'slot'}[${me}] = ${P[op.r][op.r]}. Its value is now ${valueOf(op.r)}. The naive copy also becomes ${naive[op.r].value}.`
            : `Replica ${me} subtracts ${-d}: it adds ${-d} to its own N slot, N[${me}] = ${N[op.r][op.r]} (slots never go down, or "max" could not merge them). Value: sum(P) − sum(N) = ${valueOf(op.r)}.`,
          1,
          { update: op.text, value: Number(valueOf(op.r)) },
        );
        continue;
      }
      if (op.add !== undefined) {
        tagCount[op.r]++;
        const tag = `${me}${tagCount[op.r]}`;
        allTags.push(tag);
        adds[op.r].set(tag, op.add);
        hot.add(`${op.r}:${allTags.length - 1}`);
        naive[op.r] = { value: 0, set: [...new Set([...naive[op.r].set, op.add])], at: step };
        t.snap(
          `Replica ${me} adds ${op.add} with the new tag ${tag}. Its set is now ${valueOf(op.r)}.`,
          1,
          { update: op.text, tag },
        );
        continue;
      }
      const item = op.remove ?? '';
      const seen = [...adds[op.r]]
        .filter(([tag, x]) => x === item && !removed[op.r].has(tag))
        .map(([tag]) => tag);
      for (const tag of seen) {
        removed[op.r].add(tag);
        hot.add(`${op.r}:${allTags.indexOf(tag)}`);
      }
      naive[op.r] = { value: 0, set: naive[op.r].set.filter((x) => x !== item), at: step };
      t.snap(
        seen.length
          ? `Replica ${me} removes ${item}: it marks the tag${seen.length === 1 ? '' : 's'} it has seen (${seen.join(', ')}) as removed. Tags of ${item} added elsewhere, which ${me} has not seen, are not touched. Its set: ${valueOf(op.r)}.`
          : `Replica ${me} removes ${item}, but it has not seen ${item} yet, so there is no tag to mark – nothing changes.`,
        2,
        { update: op.text, removed: seen.length },
      );
    }
    focus = -1;
    hot = new Set();
    for (const [a, b] of merges) {
      step++;
      const from = names[a];
      const to = names[b];
      const beforeValue = valueOf(b);
      hot = new Set();
      if (counter) {
        const rows = type === 'g' ? [P] : [P, N];
        rows.forEach((M, half) =>
          names.forEach((_, i) => {
            if (M[a][i] > M[b][i]) {
              M[b][i] = M[a][i];
              hot.add(`${b}:${half * k + i}`);
            }
          }),
        );
      } else {
        for (const [tag, x] of adds[a])
          if (!adds[b].has(tag)) {
            adds[b].set(tag, x);
            hot.add(`${b}:${allTags.indexOf(tag)}`);
          }
        for (const tag of removed[a])
          if (!removed[b].has(tag)) {
            removed[b].add(tag);
            hot.add(`${b}:${allTags.indexOf(tag)}`);
          }
      }
      const naiveBefore = naiveOf(b);
      const naiveWins = naive[a].at > naive[b].at;
      if (naiveWins) naive[b] = { ...naive[a], set: [...naive[a].set] };
      focus = b;
      flying = [{ id: `m${step}`, from, to, label: 'state', at: 0.6, state: 'active' }];
      t.snap(
        `${from} sends its whole state to ${to}, which merges it: ${counter ? 'every slot takes the larger of the two values' : 'the tags and the removed marks are united'}. ${hot.size ? `${plural(hot.size, 'entry', 'entries')} changed` : 'Nothing new for ' + to}; ${to}'s value goes ${beforeValue} → ${valueOf(b)}. The naive copy ${naiveWins ? `takes ${from}'s newer value ${naiveOf(b)} and throws away its own ${naiveBefore}` : `keeps its own ${naiveBefore}, which was written later`}.`,
        3,
        { merge: `${from}>${to}`, value: valueOf(b), naive: naiveOf(b) },
      );
      flying = [];
    }
    focus = -1;
    hot = new Set();
    step = ops.length + merges.length + 1;
    const values = names.map((_, r) => valueOf(r));
    const naiveValues = names.map((_, r) => naiveOf(r));
    const lost = counter
      ? naiveValues.some((x) => Number(x) !== truth)
      : naiveValues.some((x) => x !== values[0]);
    const kept = counter
      ? []
      : [...new Set(ops.filter((o) => o.remove !== undefined).map((o) => o.remove ?? ''))].filter(
          (x) => items(0).includes(x),
        );
    return t.finish(
      agree()
        ? `${k === 2 ? 'Both replicas agree' : `All ${k} replicas agree`}: ${values[0]}${counter ? ` – exactly the true total of all applied updates (${truth})` : ''}, whatever the order of the merges. The naive copies show ${naiveValues.join(', ')}${lost ? ': updates were lost, because a newer value simply replaced an older one instead of combining with it' : ''}.${kept.length ? ` ${kept.join(', ')} stayed in the set although it was removed somewhere: an add that the remove had not seen survives it – in an OR-set the add wins.` : ''}`
        : `Not all replicas have heard from everyone yet: ${names.map((n, r) => `${n} ${values[r]}`).join(', ')}. Add merges (e.g. ${names[1]}>${names[0]}) – once every update has reached every replica, they agree.`,
      4,
      {
        values: values.join(' | '),
        naive: naiveValues.join(' | '),
        converged: agree() ? 'yes' : 'no',
      },
    );
  },
};

function typeOf(text: string | undefined): Type {
  return text === 'g' || text === 'orset' ? text : 'pn';
}
