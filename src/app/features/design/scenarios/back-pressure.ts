import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellsPanel, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { Message, clusterPanel } from './cluster';

type Mode = 'unbounded' | 'drop' | 'block';

/** Boxes drawn for the buffer at most; the rest are summed up in one box. */
const SHOWN = 20;

const CODE: Record<Mode, readonly string[]> = {
  unbounded: [
    'every second:',
    '  A new requests arrive',
    '  all of them join the buffer   ▸ it never says no',
    '  the consumer serves up to S, oldest first',
  ],
  drop: [
    'every second:',
    '  A new requests arrive',
    '  space ← capacity − buffer; accept that many, drop the rest',
    '  the consumer serves up to S, oldest first',
  ],
  block: [
    'every second:',
    '  the sender makes A new requests and adds them to the ones it holds',
    '  space ← capacity − buffer; send that many, hold the rest',
    '  the consumer serves up to S, oldest first',
  ],
};

const INTRO: Record<Mode, string> = {
  unbounded:
    'Strategy: an unbounded buffer takes everything. It never refuses a request – so when the sender is faster, the buffer and the waiting time just keep growing.',
  drop: 'Strategy: a bounded buffer that drops what does not fit (load shedding). The sender gets a quick "busy" for the extra requests, and the ones that get in are served fast.',
  block:
    'Strategy: a bounded buffer that pushes back. When it is full the sender may not send more and must hold its requests – the slowdown travels back to where the work comes from.',
};

interface Req {
  readonly id: number;
  /** Second the sender made it. */
  readonly made: number;
  /** Second it entered the buffer. */
  entered: number;
}

interface Second {
  readonly t: number;
  readonly before: number;
  readonly heldBefore: number;
  readonly sent: number;
  readonly dropped: number;
  readonly heldAfter: number;
  readonly served: readonly Req[];
  readonly bufferAfterArrival: readonly Req[];
  readonly bufferAfterServe: readonly Req[];
  readonly heldList: readonly Req[];
}

export interface PressureResult {
  readonly seconds: readonly Second[];
  readonly made: number;
  readonly served: number;
  readonly dropped: number;
  readonly held: number;
  readonly waiting: number;
  readonly peak: number;
  readonly maxWait: number;
  readonly delayed: number;
  readonly maxDelay: number;
}

/** The whole run, second by second: A arrive, then up to S are served. */
export function simulatePressure(
  m: Mode,
  arrive: number,
  serve: number,
  cap: number,
  duration: number,
): PressureResult {
  let buffer: Req[] = [];
  let held: Req[] = [];
  let id = 0;
  const seconds: Second[] = [];
  let dropped = 0;
  let served = 0;
  let peak = 0;
  let maxWait = 0;
  let delayed = 0;
  let maxDelay = 0;
  for (let t = 1; t <= duration; t++) {
    const before = buffer.length;
    const heldBefore = held.length;
    const fresh = Array.from({ length: arrive }, () => ({ id: ++id, made: t, entered: t }));
    const space = m === 'unbounded' ? Infinity : Math.max(0, cap - before);
    let sent: number;
    let lost = 0;
    if (m === 'block') {
      held = [...held, ...fresh];
      const go = held.slice(0, Math.min(space, held.length));
      held = held.slice(go.length);
      for (const r of go) r.entered = t;
      buffer = [...buffer, ...go];
      sent = go.length;
    } else {
      const go = fresh.slice(0, Math.min(space, fresh.length));
      lost = fresh.length - go.length;
      buffer = [...buffer, ...go];
      sent = go.length;
    }
    dropped += lost;
    const afterArrival = [...buffer];
    peak = Math.max(peak, buffer.length);
    const out = buffer.slice(0, serve);
    buffer = buffer.slice(out.length);
    served += out.length;
    for (const r of out) {
      maxWait = Math.max(maxWait, t - r.entered);
      maxDelay = Math.max(maxDelay, t - r.made);
      if (r.entered > r.made) delayed++;
    }
    seconds.push({
      t,
      before,
      heldBefore,
      sent,
      dropped: lost,
      heldAfter: held.length,
      served: out,
      bufferAfterArrival: afterArrival,
      bufferAfterServe: [...buffer],
      heldList: [...held],
    });
  }
  delayed += [...buffer, ...held].filter((r) => r.entered > r.made || held.includes(r)).length;
  return {
    seconds,
    made: id,
    served,
    dropped,
    held: held.length,
    waiting: buffer.length,
    peak,
    maxWait,
    delayed,
    maxDelay,
  };
}

export const BACK_PRESSURE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'back-pressure',
  legend: [
    { state: 'active', label: 'Requests moving now / current second' },
    { state: 'found', label: 'Served' },
    { state: 'new', label: 'Just joined the buffer' },
    { state: 'frontier', label: 'Held back at the sender' },
    { state: 'removed', label: 'Dropped' },
    { state: 'compare', label: 'Buffer full' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Strategy',
      kind: 'choice',
      default: 'unbounded',
      options: [
        { id: 'unbounded', label: 'Unbounded buffer' },
        { id: 'drop', label: 'Bounded + drop' },
        { id: 'block', label: 'Bounded + back pressure' },
      ],
    },
    {
      id: 'arrival',
      label: 'Arrivals per second (A)',
      kind: 'number',
      default: '5',
      min: 1,
      max: 9,
    },
    { id: 'service', label: 'Served per second (S)', kind: 'number', default: '3', min: 1, max: 9 },
    { id: 'capacity', label: 'Buffer capacity', kind: 'number', default: '6', min: 1, max: 20 },
    { id: 'seconds', label: 'Seconds to run', kind: 'number', default: '10', min: 3, max: 20 },
  ],
  examples: [
    { label: 'Consumer fast enough', values: { mode: 'unbounded', arrival: '3', service: '4' } },
    {
      label: 'Load shedding',
      values: { mode: 'drop', arrival: '8', service: '3', capacity: '5' },
    },
  ],
  help: 'Each second, A requests arrive first and then the consumer serves up to S of the oldest. The capacity only matters for the two bounded strategies. Try all three with the same numbers.',
  code: (v) => CODE[mode(v['mode'])],
  random: (rand, v) => ({
    ...v,
    arrival: String(randomInt(rand, 2, 9)),
    service: String(randomInt(rand, 1, 6)),
    capacity: String(randomInt(rand, 2, 12)),
    seconds: String(randomInt(rand, 5, 12)),
  }),
  run: (v) => {
    const m = mode(v['mode']);
    const A = parseOneInt(v['arrival'], 'the arrivals per second', 1, 9);
    const S = parseOneInt(v['service'], 'the requests served per second', 1, 9);
    const cap = parseOneInt(v['capacity'], 'the buffer capacity', 1, 20);
    const D = parseOneInt(v['seconds'], 'the seconds to run', 3, 20);
    const bounded = m !== 'unbounded';
    const res = simulatePressure(m, A, S, cap, D);
    const top = Math.max(1, ...res.seconds.map((s) => s.bufferAfterArrival.length));

    let shown = 0;
    let buffer: readonly Req[] = [];
    let fresh = new Set<number>();
    let held = 0;
    let served = 0;
    let dropped = 0;
    let longest = 0;
    let now = 0;
    let flying: Message[] = [];

    const bufferPanel = (): CellsPanel => {
      const cells = buffer.slice(0, SHOWN).map((r) => ({
        id: r.id,
        value: `${r.made}`,
        caption: '',
        state: fresh.has(r.id) ? ('new' as const) : ('default' as const),
      }));
      if (buffer.length > SHOWN)
        cells.push({
          id: -1,
          value: `+${buffer.length - SHOWN}`,
          caption: 'more',
          state: 'default',
        });
      const free = bounded ? Math.max(0, cap - buffer.length) : buffer.length ? 0 : 1;
      return {
        kind: 'cells',
        label: `buffer (front first; each box shows the second its request was made)`,
        size: 34,
        cells: [
          ...cells,
          ...Array.from({ length: free }, (_, i) => ({
            id: `free${i}`,
            value: '',
            caption: '',
            empty: true,
          })),
        ],
      };
    };

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'second', value: now },
        { label: 'in the buffer', value: buffer.length },
        { label: 'served', value: served },
        ...(m === 'drop' ? [{ label: 'dropped', value: dropped }] : []),
        ...(m === 'block' ? [{ label: 'held by the sender', value: held }] : []),
        { label: 'longest wait', value: `${longest} s` },
      ],
      panels: [
        clusterPanel(
          'sender → buffer → consumer',
          [
            {
              id: 'sender',
              x: 0,
              y: 0,
              label: 'sender',
              width: 84,
              sub: m === 'block' ? `${held} held` : `${A} per second`,
              state: held ? 'frontier' : undefined,
            },
            {
              id: 'buffer',
              x: 200,
              y: 0,
              label: 'buffer',
              width: 84,
              sub: bounded ? `${buffer.length} / ${cap}` : `${buffer.length}`,
              state: bounded && buffer.length >= cap ? 'compare' : undefined,
            },
            {
              id: 'consumer',
              x: 400,
              y: 0,
              label: 'consumer',
              width: 96,
              sub: `${S} per second`,
            },
          ],
          [
            { from: 'sender', to: 'buffer', directed: true },
            { from: 'buffer', to: 'consumer', directed: true },
          ],
          flying,
        ),
        bufferPanel(),
        {
          kind: 'bars',
          label: 'requests in the buffer after each second',
          height: 130,
          max: top,
          bars: res.seconds.slice(0, shown).map((s, i) => ({
            id: s.t,
            value: s.bufferAfterServe.length,
            caption: `${s.t}`,
            state: (i === shown - 1
              ? 'active'
              : bounded && s.bufferAfterArrival.length >= cap
                ? 'compare'
                : 'default') as VisualState,
          })),
        },
      ],
    }));

    t.snap(
      `Goal: see what a system should do when requests come faster than they can be handled. Here A = ${A} arrive per second and the consumer serves S = ${S}${A > S ? ` – ${A - S} too many every second` : ' – so this time it keeps up'}. ${INTRO[m]}`,
      -1,
      { A, S, ...(bounded ? { capacity: cap } : {}), seconds: D },
    );

    for (const s of res.seconds) {
      now = s.t;
      const space = bounded ? Math.max(0, cap - s.before) : 0;
      buffer = s.bufferAfterArrival;
      const joined = new Set(buffer.filter((r) => r.entered === s.t).map((r) => r.id));
      fresh = joined;
      held = s.heldAfter;
      dropped += s.dropped;
      flying = [
        ...(s.sent
          ? [{ id: 'in', from: 'sender', to: 'buffer', label: `+${s.sent}`, at: 0.55 }]
          : []),
        ...(s.dropped
          ? [
              {
                id: 'drop',
                from: 'sender',
                to: 'buffer',
                label: `✗${s.dropped}`,
                state: 'removed' as const,
                at: 0.3,
                shift: 22,
              },
            ]
          : []),
      ];
      const note =
        m === 'unbounded'
          ? `Second ${s.t}: ${A} new requests arrive and all of them join the buffer: ${s.before} + ${A} = ${buffer.length}.`
          : m === 'drop'
            ? `Second ${s.t}: ${A} new requests arrive. Space = ${cap} − ${s.before} = ${space}, so ${s.dropped ? `${s.sent} ${s.sent === 1 ? 'is' : 'are'} accepted and ${s.dropped} dropped – the sender gets a quick "busy, try later" for those (dropped so far: ${dropped}).` : `all ${A} fit.`}`
            : `Second ${s.t}: the sender makes ${A} new requests${s.heldBefore ? ` and still holds ${s.heldBefore} from before` : ''}. Space = ${cap} − ${s.before} = ${space}, so it may send ${s.sent}${s.heldAfter ? ` and must hold ${s.heldAfter} back – nothing is lost, the sender is simply made to wait (back pressure)` : ''}.`;
      t.snap(note, m === 'unbounded' ? 2 : m === 'drop' || s.heldAfter ? 2 : 1, {
        second: s.t,
        arrived: A,
        ...(bounded ? { space: `${cap} − ${s.before} = ${space}` } : {}),
        joined: s.sent,
        ...(m === 'drop' ? { dropped: s.dropped } : {}),
        ...(m === 'block' ? { held: s.heldAfter } : {}),
      });

      shown = s.t;
      buffer = s.bufferAfterServe;
      fresh = new Set();
      served += s.served.length;
      const waits = s.served.map((r) => s.t - r.entered);
      const lo = Math.min(...waits);
      const hi = Math.max(...waits);
      longest = Math.max(longest, ...waits, 0);
      const senderWait = Math.max(0, ...s.served.map((r) => r.entered - r.made));
      flying = s.served.length
        ? [
            {
              id: 'out',
              from: 'buffer',
              to: 'consumer',
              label: `${s.served.length}`,
              state: 'found',
              at: 0.55,
            },
          ]
        : [];
      t.snap(
        s.served.length
          ? `The consumer serves ${s.served.length} (at most ${S} per second), oldest first. They waited ${lo === hi ? `${lo} s` : `${lo}–${hi} s`} in the buffer${senderWait ? `, and before that up to ${senderWait} s at the sender` : ''}. ${plural(buffer.length, 'request')} left in the buffer.`
          : 'The buffer is empty, so the consumer has nothing to do this second.',
        3,
        {
          second: s.t,
          served: s.served.length,
          'in the buffer': buffer.length,
          'longest wait so far': `${longest} s`,
        },
      );
    }

    flying = [];
    const keepsUp = A <= S && res.dropped === 0 && res.delayed === 0;
    const summary = keepsUp
      ? `The consumer keeps up (A = ${A} ≤ S = ${S}): all ${res.made} requests were served with a longest wait of ${res.maxWait} s, and the buffer never held more than ${res.peak}. Strategies only matter once the sender is faster than the consumer.`
      : m === 'unbounded'
        ? `After ${D} s: ${res.made} made, ${res.served} served, ${res.waiting} still waiting. The buffer grew by A − S = ${A - S} every second and the longest wait reached ${res.maxWait} s – a new request now waits about ${res.waiting} ÷ ${S} ≈ ${Math.ceil(res.waiting / S)} s. Nothing was refused, but memory and waiting time grow for as long as the overload lasts.`
        : m === 'drop'
          ? `After ${D} s: ${res.made} made, ${res.served} served, ${res.dropped} dropped (${Math.round((100 * res.dropped) / res.made)} %). The buffer never held more than ${cap}, so no accepted request waited more than ${res.maxWait} s. Shedding the extra load early keeps the service fast for those who get in.`
          : `After ${D} s: ${res.made} made, ${res.served} served, ${res.waiting} in the buffer and ${res.held} still held by the sender – nothing was lost. The buffer never held more than ${cap} and nobody waited more than ${res.maxWait} s in it; ${plural(res.delayed, 'request')} had to wait at the sender (up to ${res.maxDelay} s from being made to being served). The sender must slow down to S = ${S} per second, e.g. by reading less from its own source.`;
    return t.finish(summary, -1, {
      made: res.made,
      served: res.served,
      ...(m === 'drop' ? { dropped: res.dropped } : {}),
      ...(m === 'block' ? { 'held by the sender': res.held, delayed: res.delayed } : {}),
      'still in the buffer': res.waiting,
      'longest wait (s)': res.maxWait,
    });
  },
};

function mode(text: string | undefined): Mode {
  return text === 'drop' || text === 'block' ? text : 'unbounded';
}
