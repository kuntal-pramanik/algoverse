import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { SceneTracer, graphPanel, matrixPanel } from '../../../ui/scene-view/scene';

const PROCS = ['A', 'B', 'C'];
const MAX_EVENTS = 16;
const GAP = 64;
const ROW = 95;

type Kind = 'local' | 'send' | 'recv';

interface Ev {
  readonly id: string;
  readonly proc: number;
  readonly kind: Kind;
  readonly peer: number;
  readonly at: number;
  readonly vec: readonly number[];
  readonly lamport: number;
  /** For a receive: the send it belongs to. */
  readonly from?: string;
}

const CODE = [
  'every process keeps a vector V = [A, B, C], all 0 at the start',
  'local event: V[me] += 1',
  'send: V[me] += 1, put a copy of V on the message',
  'receive: V = max(V, V_msg) entry by entry, then V[me] += 1',
  'compare a, b: V(a) ≤ V(b) in every entry (and not equal) → a happened before b',
  '  neither ≤ the other → a and b are concurrent',
  'Lamport clock: one number, L = max(L, L_msg) + 1 – a → b gives L(a) < L(b), not the reverse',
];

const show = (v: readonly number[]): string => `[${v.join(',')}]`;

export const VECTOR_CLOCKS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'vector-clocks',
  legend: [
    { state: 'active', label: 'Event being stamped' },
    { state: 'path', label: 'Message' },
    { state: 'compare', label: 'Events compared' },
    { state: 'sorted', label: 'Entry ≤ the other' },
    { state: 'removed', label: 'Entry larger than the other' },
    { state: 'visited', label: 'Changed entry' },
  ],
  fields: [
    {
      id: 'script',
      label: 'Events (A local, A send B, B recv A …)',
      kind: 'text',
      default:
        'A send B, A local, B local, B recv A, B send C, C local, C recv B, A send C, C recv A',
    },
    { id: 'compare', label: 'Compare two events', kind: 'text', default: 'A2, C2' },
  ],
  examples: [
    {
      label: 'A chain of messages',
      values: {
        script:
          'A send B, A local, B local, B recv A, B send C, C local, C recv B, A send C, C recv A',
        compare: 'A1, C2',
      },
    },
    {
      label: 'Crossing messages',
      values: { script: 'A send B, B send A, A recv B, B recv A, C local', compare: 'A2, B2' },
    },
  ],
  help: 'Three processes A, B and C. Write events separated by commas: "A local", "A send B" and "B recv A" (B takes the oldest message from A that is on its way). Events are named by process and number: A1, A2, B1…',
  code: () => CODE,
  random: (rand, v) => {
    const parts: string[] = [];
    const queue: [number, number][] = [];
    const count: number[] = [0, 0, 0];
    const len = randomInt(rand, 6, 12);
    for (let i = 0; i < len; i++) {
      const p = randomInt(rand, 0, 2);
      const r = rand();
      const q = queue.findIndex(([, to]) => to === p);
      if (q >= 0 && r < 0.4) {
        parts.push(`${PROCS[p]} recv ${PROCS[queue[q][0]]}`);
        queue.splice(q, 1);
      } else if (r < 0.75) {
        const to = (p + randomInt(rand, 1, 2)) % 3;
        parts.push(`${PROCS[p]} send ${PROCS[to]}`);
        queue.push([p, to]);
      } else parts.push(`${PROCS[p]} local`);
      count[p]++;
    }
    const used = [0, 1, 2].filter((p) => count[p] > 0);
    const a = used[0];
    const b = used[used.length - 1];
    const ea = `${PROCS[a]}1`;
    const eb = `${PROCS[b]}${count[b]}`;
    return { ...v, script: parts.join(', '), compare: ea === eb ? `${ea}, ${ea}` : `${ea}, ${eb}` };
  },
  run: (v) => {
    const script = parseText(v['script'], 'events', 400);
    const tokens = script
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length > MAX_EVENTS)
      throw new InputError(
        `Please use at most ${MAX_EVENTS} events so the diagram stays readable.`,
      );
    const events: Ev[] = [];
    const vec = PROCS.map(() => [0, 0, 0]);
    const lam = [0, 0, 0];
    const inFlight: { from: number; to: number; send: Ev }[] = [];
    const steps: { ev: Ev; before: readonly number[]; lBefore: number; msg?: Ev }[] = [];
    tokens.forEach((tok, at) => {
      const m = /^([abc])\s+(local|send|recv|receive)(?:\s+(?:to\s+|from\s+)?([abc]))?$/i.exec(tok);
      if (!m)
        throw new InputError(
          `"${tok}" is not an event. Write "A local", "A send B" or "B recv A" (processes A, B, C).`,
        );
      const p = PROCS.indexOf(m[1].toUpperCase());
      const kind: Kind = m[2].toLowerCase().startsWith('rec')
        ? 'recv'
        : (m[2].toLowerCase() as Kind);
      const peer = m[3] ? PROCS.indexOf(m[3].toUpperCase()) : -1;
      if (kind !== 'local' && peer < 0)
        throw new InputError(`"${tok}": say who – e.g. "${m[1].toUpperCase()} ${kind} B".`);
      if (kind === 'local' && peer >= 0)
        throw new InputError(`"${tok}": a local event has no other process.`);
      if (peer === p) throw new InputError(`"${tok}": a process does not message itself.`);
      const before = vec[p].slice();
      const lBefore = lam[p];
      let msg: Ev | undefined;
      if (kind === 'recv') {
        const q = inFlight.findIndex((f) => f.from === peer && f.to === p);
        if (q < 0)
          throw new InputError(
            `"${tok}": there is no message from ${PROCS[peer]} to ${PROCS[p]} on its way at that point – send one first.`,
          );
        msg = inFlight[q].send;
        inFlight.splice(q, 1);
        vec[p] = vec[p].map((x, i) => Math.max(x, msg!.vec[i]));
        lam[p] = Math.max(lam[p], msg.lamport);
      }
      vec[p][p]++;
      lam[p]++;
      const id = `${PROCS[p]}${events.filter((e) => e.proc === p).length + 1}`;
      const ev: Ev = {
        id,
        proc: p,
        kind,
        peer,
        at,
        vec: vec[p].slice(),
        lamport: lam[p],
        from: msg?.id,
      };
      events.push(ev);
      if (kind === 'send') inFlight.push({ from: p, to: peer, send: ev });
      steps.push({ ev, before, lBefore, msg });
    });
    const pair = (v['compare'] ?? '')
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((s) => s.toUpperCase());
    if (pair.length !== 2) throw new InputError('Name two events to compare, e.g. A2, C1.');
    const [ea, eb] = pair.map((id) => {
      const e = events.find((x) => x.id === id);
      if (!e)
        throw new InputError(
          `There is no event ${id}. The events are ${events.map((x) => x.id).join(', ')}.`,
        );
      return e;
    });

    let shown = 0;
    let focus = '';
    let picked: string[] = [];
    let changed: [number, number] | null = null;
    let cmp: { rows: number[][]; marks: VisualState[][] } | null = null;
    const t = new SceneTracer(() => {
      const visible = events.slice(0, shown);
      const nodes: GraphNodeDatum[] = PROCS.map((p, i) => ({
        id: p,
        x: -GAP,
        y: i * ROW,
        label: p,
        shape: 'rect',
        width: 40,
        state: 'pivot',
      }));
      const edges: GraphEdgeDatum[] = [];
      for (const e of visible) {
        nodes.push({
          id: e.id,
          x: e.at * GAP,
          y: e.proc * ROW,
          label: e.id,
          sub: show(e.vec),
          badge: `L${e.lamport}`,
          state: picked.includes(e.id) ? 'compare' : e.id === focus ? 'active' : undefined,
        });
        const prev = [...visible.filter((x) => x.proc === e.proc && x.at < e.at)].pop();
        edges.push({
          id: `${prev?.id ?? PROCS[e.proc]}>${e.id}`,
          from: prev?.id ?? PROCS[e.proc],
          to: e.id,
          directed: true,
        });
        if (e.from && visible.some((x) => x.id === e.from))
          edges.push({
            id: `${e.from}~${e.id}`,
            from: e.from,
            to: e.id,
            directed: true,
            dashed: true,
            state: 'path',
          });
      }
      const panels = [
        graphPanel(
          'process-time diagram (sub = vector clock, badge = Lamport clock)',
          nodes,
          edges,
          22,
        ),
        matrixPanel(
          'current vector of each process',
          vec.map((_, p) => {
            const last = [...visible.filter((e) => e.proc === p)].pop();
            return last ? [...last.vec] : [0, 0, 0];
          }),
          (r, c) => (changed && changed[0] === r && changed[1] === c ? 'visited' : undefined),
          { rows: PROCS, cols: PROCS },
        ),
      ];
      if (cmp)
        panels.push(
          matrixPanel('comparison entry by entry', cmp.rows, (r, c) => cmp!.marks[r][c], {
            rows: [ea.id, eb.id],
            cols: PROCS,
          }),
        );
      return {
        chips: [
          { label: 'events', value: `${shown} / ${events.length}` },
          { label: 'messages', value: events.filter((e) => e.kind === 'send').length },
        ],
        panels,
      };
    });

    t.snap(
      `Goal: tell which events could have caused which. Wall clocks on different machines disagree, so each process keeps a vector with one counter per process – "how many events of A, B and C do I know about". ${tokens.length} events will be stamped, then ${ea.id} and ${eb.id} are compared.`,
      0,
      { events: tokens.length },
    );
    for (const { ev, before, lBefore, msg } of steps) {
      shown++;
      focus = ev.id;
      const me = PROCS[ev.proc];
      changed = [ev.proc, ev.proc];
      const note =
        ev.kind === 'local'
          ? `${ev.id}: a local event on ${me}. ${me} adds 1 to its own entry: ${show(before)} → ${show(ev.vec)}. Lamport: ${lBefore} + 1 = ${ev.lamport}.`
          : ev.kind === 'send'
            ? `${ev.id}: ${me} sends a message to ${PROCS[ev.peer]}. Sending is an event too: ${show(before)} → ${show(ev.vec)}, and the message carries ${show(ev.vec)} (Lamport ${ev.lamport}).`
            : `${ev.id}: ${me} receives ${msg!.id}'s message carrying ${show(msg!.vec)}. Take the larger value in each entry: max(${show(before)}, ${show(msg!.vec)}) = ${show(before.map((x, i) => Math.max(x, msg!.vec[i])))}, then add 1 for ${me} → ${show(ev.vec)}. Lamport: max(${lBefore}, ${msg!.lamport}) + 1 = ${ev.lamport}.`;
      t.snap(note, ev.kind === 'local' ? 1 : ev.kind === 'send' ? 2 : 3, {
        event: ev.id,
        V: show(ev.vec),
        L: ev.lamport,
      });
    }
    focus = '';
    changed = null;
    picked = [ea.id, eb.id];
    const aLeB = ea.vec.every((x, i) => x <= eb.vec[i]);
    const bLeA = eb.vec.every((x, i) => x <= ea.vec[i]);
    const same = ea.id === eb.id;
    cmp = {
      rows: [[...ea.vec], [...eb.vec]],
      marks: [
        ea.vec.map((x, i) => (x <= eb.vec[i] ? 'sorted' : 'removed')),
        eb.vec.map((x, i) => (x <= ea.vec[i] ? 'sorted' : 'removed')),
      ],
    };
    const verdict = same
      ? `${ea.id} is compared with itself – the vectors are equal, it is the same event.`
      : aLeB
        ? `Every entry of ${ea.id} is ≤ the one of ${eb.id}: ${ea.id} happened before ${eb.id} (${ea.id} → ${eb.id}). ${eb.id} "knows" about ${ea.id} through a chain of events and messages.`
        : bLeA
          ? `Every entry of ${eb.id} is ≤ the one of ${ea.id}: ${eb.id} happened before ${ea.id} (${eb.id} → ${ea.id}).`
          : `Neither is ≤ the other: ${ea.id} is larger in ${PROCS.filter((_, i) => ea.vec[i] > eb.vec[i]).join(', ')}, ${eb.id} is larger in ${PROCS.filter((_, i) => eb.vec[i] > ea.vec[i]).join(', ')}. So ${ea.id} and ${eb.id} are concurrent: no message chain links them, and neither could have caused the other.`;
    t.snap(
      `Compare ${ea.id} ${show(ea.vec)} with ${eb.id} ${show(eb.vec)} entry by entry. ${verdict}`,
      same || aLeB || bLeA ? 4 : 5,
      {
        [ea.id]: show(ea.vec),
        [eb.id]: show(eb.vec),
        result: same ? 'same' : aLeB || bLeA ? 'happened before' : 'concurrent',
      },
    );
    const concurrent = !same && !aLeB && !bLeA;
    const lowL = ea.lamport <= eb.lamport ? ea : eb;
    const highL = lowL === ea ? eb : ea;
    t.snap(
      `Lamport clocks: L(${ea.id}) = ${ea.lamport}, L(${eb.id}) = ${eb.lamport}. ${
        concurrent
          ? ea.lamport === eb.lamport
            ? 'Equal numbers – and the events are indeed unrelated.'
            : `L(${lowL.id}) < L(${highL.id}), yet ${lowL.id} did not happen before ${highL.id}. A single number cannot tell "before" from "at the same time"; the vector can.`
          : same
            ? 'The same event has the same number.'
            : `The earlier event has the smaller number, as Lamport clocks promise.`
      }`,
      6,
      { [`L(${ea.id})`]: ea.lamport, [`L(${eb.id})`]: eb.lamport },
    );
    return t.finish(
      `${events.length} events stamped with ${events.filter((e) => e.kind === 'send').length} messages${inFlight.length ? ` (${inFlight.length} still on the way)` : ''}. ${ea.id} and ${eb.id}: ${same ? 'the same event' : concurrent ? 'concurrent' : aLeB ? `${ea.id} happened before ${eb.id}` : `${eb.id} happened before ${ea.id}`}. Each stamp costs one counter per process – O(n) – which is why big systems use them only between a few replicas.`,
      concurrent ? 5 : 4,
      { result: same ? 'same' : concurrent ? 'concurrent' : 'happened before' },
    );
  },
};
