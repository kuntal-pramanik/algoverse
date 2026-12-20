import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { parseNumberSet } from './lists';

const MAX_TICKS = 200;

const GBN_CODE = [
  'send while next < base + W: send packet next; next = next + 1',
  'receiver: if seq == expected: deliver it, expected = expected + 1',
  '          else: drop it (go-back-N keeps no out-of-order packets)',
  '          send ACK expected − 1 (cumulative: "all up to here arrived")',
  'sender on ACK k ≥ base: base = k + 1 (the window slides), restart the timer',
  'timer of the oldest packet runs out: resend every packet from base to next − 1',
  'done when base > N',
];

const SR_CODE = [
  'send while next < base + W: send packet next, start its own timer',
  'receiver: if seq fits its window: keep it and send ACK seq',
  '          deliver the in-order run; an old packet is only ACKed again',
  'sender on ACK k: mark k acknowledged; slide base past acknowledged packets',
  'timer of packet k runs out: resend only packet k',
  'done when base > N',
];

type Mode = 'gbn' | 'sr';

interface Msg {
  readonly kind: 'data' | 'ack';
  readonly seq: number;
  readonly lost: boolean;
  /** Tick on which it arrives. */
  readonly at: number;
}

export interface WindowResult {
  readonly sends: number;
  readonly ticks: number;
  readonly delivered: readonly number[];
  readonly timeouts: number;
}

interface Setup {
  readonly mode: Mode;
  readonly w: number;
  readonly n: number;
  readonly timeout: number;
  readonly lostData: readonly number[];
  readonly lostAcks: readonly number[];
}

function setupOf(v: FieldValues): Setup {
  const n = parseOneInt(v['packets'], 'the number of packets', 2, 16);
  return {
    mode: v['mode'] === 'sr' ? 'sr' : 'gbn',
    w: parseOneInt(v['window'], 'the window size', 1, 8),
    n,
    timeout: parseOneInt(v['timeout'], 'the timeout', 3, 8),
    lostData: parseNumberSet(v['lost'], 'lost packets', n),
    lostAcks: parseNumberSet(v['lostAcks'], 'lost ACKs', n),
  };
}

/** Runs the whole simulation; `frame` is called once per tick with the events of that tick. */
function simulate(
  s: Setup,
  frame?: (tick: number, events: string[], line: number, view: View) => void,
): WindowResult {
  const { mode, w, n, timeout } = s;
  const dataLossLeft = new Set(s.lostData);
  const ackLossLeft = new Set(s.lostAcks);
  const sendCount = new Array<number>(n + 1).fill(0);
  const sentAt = new Array<number>(n + 1).fill(-1);
  const acked = new Array<boolean>(n + 1).fill(false);
  const lastLost = new Array<boolean>(n + 1).fill(false);
  const received = new Array<boolean>(n + 1).fill(false);
  const delivered: number[] = [];
  let base = 1;
  let next = 1;
  let expected = 1;
  let timer = -1; // go-back-N: start of the single timer
  let wire: Msg[] = [];
  let sends = 0;
  let timeouts = 0;
  let tick = 0;

  const send = (seq: number, t: number, events: string[]) => {
    const lost = dataLossLeft.has(seq);
    dataLossLeft.delete(seq);
    sendCount[seq]++;
    sends++;
    sentAt[seq] = t;
    lastLost[seq] = lost;
    wire.push({ kind: 'data', seq, lost, at: t + 1 });
    events.push(
      `${sendCount[seq] > 1 ? 'resend' : 'send'} P${seq}${lost ? ' (it gets lost)' : ''}`,
    );
  };
  const ack = (seq: number, t: number, events: string[]) => {
    const lost = ackLossLeft.has(seq);
    ackLossLeft.delete(seq);
    wire.push({ kind: 'ack', seq, lost, at: t + 1 });
    events.push(`ACK ${seq}${lost ? ' (lost)' : ''}`);
  };

  while (base <= n && tick < MAX_TICKS) {
    tick++;
    const events: string[] = [];
    let line = 0;
    const arriving = wire.filter((m) => m.at === tick);
    wire = wire.filter((m) => m.at > tick);
    // 1. the receiver takes the packets of this tick
    for (const m of arriving.filter((x) => x.kind === 'data')) {
      if (m.lost) continue;
      if (mode === 'gbn') {
        if (m.seq === expected) {
          received[m.seq] = true;
          delivered.push(m.seq);
          expected++;
          events.push(`receiver delivers P${m.seq}`);
          line = 1;
        } else {
          events.push(`receiver drops P${m.seq} (it waits for P${expected})`);
          line = 2;
        }
        ack(expected - 1, tick, events);
      } else {
        if (m.seq >= expected && m.seq < expected + w) {
          if (!received[m.seq]) events.push(`receiver keeps P${m.seq}`);
          received[m.seq] = true;
          line = 1;
          while (received[expected]) {
            delivered.push(expected);
            events.push(`delivers P${expected}`);
            expected++;
            line = 2;
          }
        } else {
          events.push(`receiver already has P${m.seq}`);
          line = 2;
        }
        ack(m.seq, tick, events);
      }
    }
    // 2. the sender takes the ACKs of this tick
    for (const m of arriving.filter((x) => x.kind === 'ack')) {
      if (m.lost) continue;
      if (mode === 'gbn') {
        if (m.seq >= base) {
          for (let k = base; k <= m.seq; k++) acked[k] = true;
          base = m.seq + 1;
          timer = base < next ? tick : -1;
          events.push(`sender gets ACK ${m.seq}: base → ${base}`);
          line = 4;
        } else events.push(`sender ignores old ACK ${m.seq}`);
      } else {
        if (!acked[m.seq]) {
          acked[m.seq] = true;
          while (base <= n && acked[base]) base++;
          events.push(`sender gets ACK ${m.seq}${base <= n ? `, base = ${base}` : ''}`);
          line = 3;
        }
      }
    }
    // 3. timeouts
    if (mode === 'gbn') {
      if (timer >= 0 && base < next && tick - timer >= timeout) {
        timeouts++;
        events.push(`timeout for P${base} after ${timeout} ticks: go back to P${base}`);
        for (let k = base; k < next; k++) send(k, tick, events);
        timer = tick;
        line = 5;
      }
    } else {
      for (let k = base; k < next; k++)
        if (!acked[k] && tick - sentAt[k] >= timeout) {
          timeouts++;
          events.push(`timeout for P${k}`);
          send(k, tick, events);
          line = 4;
        }
    }
    // 4. new packets that fit into the window
    while (next < base + w && next <= n) {
      if (mode === 'gbn' && timer < 0) timer = tick;
      send(next, tick, events);
      next++;
    }
    if (!events.length) events.push('nothing arrives; the timers keep running');
    frame?.(tick, events, base > n ? (mode === 'gbn' ? 6 : 5) : line, {
      base,
      next,
      expected,
      sendCount: [...sendCount],
      acked: [...acked],
      lastLost: [...lastLost],
      received: [...received],
      wire: [...wire],
      sends,
    });
  }
  return { sends, ticks: tick, delivered, timeouts };
}

interface View {
  readonly base: number;
  readonly next: number;
  readonly expected: number;
  readonly sendCount: readonly number[];
  readonly acked: readonly boolean[];
  readonly lastLost: readonly boolean[];
  readonly received: readonly boolean[];
  readonly wire: readonly Msg[];
  readonly sends: number;
}

/** The outcome of a run (for checks). */
export const slidingWindow = (v: FieldValues): WindowResult => simulate(setupOf(v));

export const TCP_SLIDING_WINDOW: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'tcp-sliding-window',
  legend: [
    { state: 'sorted', label: 'Acknowledged / delivered' },
    { state: 'active', label: 'Sent, waiting for its ACK' },
    { state: 'removed', label: 'Lost on the way' },
    { state: 'compare', label: 'Kept out of order (selective repeat)' },
    { state: 'muted', label: 'Outside the window' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Repair strategy',
      kind: 'choice',
      default: 'gbn',
      options: [
        { id: 'gbn', label: 'Go-back-N' },
        { id: 'sr', label: 'Selective repeat' },
      ],
    },
    { id: 'packets', label: 'Packets N', kind: 'number', default: '8', min: 2, max: 16 },
    { id: 'window', label: 'Window size W', kind: 'number', default: '4', min: 1, max: 8 },
    {
      id: 'timeout',
      label: 'Timeout (ticks; a round trip takes 2)',
      kind: 'number',
      default: '4',
      min: 3,
      max: 8,
    },
    {
      id: 'lost',
      label: 'Packets lost on their first trip',
      kind: 'text',
      default: '3',
      placeholder: 'e.g. 3 6 or none',
    },
    {
      id: 'lostAcks',
      label: 'ACK numbers lost the first time',
      kind: 'text',
      default: 'none',
      placeholder: 'e.g. 5 or none',
    },
  ],
  examples: [
    { label: 'Selective repeat, two losses', values: { mode: 'sr', lost: '3 6' } },
    { label: 'Window 1 = stop and wait', values: { window: '1', lost: '2' } },
    { label: 'A lost ACK', values: { lost: 'none', lostAcks: '2' } },
  ],
  help: 'Time moves in ticks: a packet needs 1 tick to reach the receiver and its ACK 1 tick back. The sender may have up to W packets on the way. A loss is repaired by a timeout.',
  code: (v) => (v['mode'] === 'sr' ? SR_CODE : GBN_CODE),
  random: (rand, v) => {
    const n = randomInt(rand, 4, 12);
    const pick = () => String(randomInt(rand, 1, n));
    return {
      ...v,
      mode: rand() < 0.5 ? 'gbn' : 'sr',
      packets: String(n),
      window: String(randomInt(rand, 1, 6)),
      timeout: String(randomInt(rand, 3, 6)),
      lost: rand() < 0.2 ? 'none' : [pick(), rand() < 0.5 ? pick() : ''].join(' ').trim(),
      lostAcks: rand() < 0.6 ? 'none' : pick(),
    };
  },
  run: (v) => {
    const s = setupOf(v);
    const { mode, w, n, timeout } = s;
    let view: View = {
      base: 1,
      next: 1,
      expected: 1,
      sendCount: new Array<number>(n + 1).fill(0),
      acked: new Array<boolean>(n + 1).fill(false),
      lastLost: new Array<boolean>(n + 1).fill(false),
      received: new Array<boolean>(n + 1).fill(false),
      wire: [],
      sends: 0,
    };
    let tick = 0;
    const seqs = Array.from({ length: n }, (_, i) => i + 1);

    const t = new SceneTracer(() => {
      const marks: Record<number, VisualState> = {};
      seqs.forEach((q, i) => {
        if (view.acked[q]) marks[i] = 'sorted';
        else if (view.sendCount[q] && view.lastLost[q]) marks[i] = 'removed';
        else if (view.sendCount[q]) marks[i] = 'active';
        else if (q >= view.base + w) marks[i] = 'muted';
      });
      const recv: Record<number, VisualState> = {};
      seqs.forEach((q, i) => {
        if (q < view.expected) recv[i] = 'sorted';
        else if (view.received[q]) recv[i] = 'compare';
        else if (mode === 'sr' && q >= view.expected + w) recv[i] = 'muted';
      });
      const pointers = [];
      if (view.base <= n) pointers.push({ index: view.base - 1, label: 'base' });
      if (view.next <= n) pointers.push({ index: view.next - 1, label: 'next', above: true });
      const wire = view.wire;
      return {
        chips: [
          { label: 'tick', value: tick },
          { label: 'window', value: `${view.base} … ${Math.min(n, view.base + w - 1)}` },
          { label: 'sends', value: view.sends },
          { label: 'delivered', value: `${view.expected - 1} / ${n}` },
        ],
        panels: [
          cellsPanel(
            `sender: packets 1–${n} (window W = ${w})`,
            seqs.map((q) => `P${q}`),
            marks,
            pointers,
            seqs.map((q) => (view.sendCount[q] ? `sent ${view.sendCount[q]}×` : '')),
          ),
          cellsPanel(
            'on the wire (arrives next tick)',
            wire.length
              ? wire.map((m) => (m.kind === 'data' ? `P${m.seq} →` : `← A${m.seq}`))
              : ['–'],
            Object.fromEntries(
              wire.map((m, i) => [i, m.lost ? 'removed' : m.kind === 'ack' ? 'visited' : 'active']),
            ),
            [],
            wire.length ? wire.map((m) => (m.lost ? 'lost' : '')) : [''],
          ),
          cellsPanel(
            mode === 'gbn' ? 'receiver (in order only)' : `receiver (window ${w})`,
            seqs.map((q) => `P${q}`),
            recv,
            view.expected <= n ? [{ index: view.expected - 1, label: 'expected' }] : [],
          ),
        ],
      };
    });

    t.snap(
      `Goal: send ${n} packets over a network that can lose them, quickly and without gaps. The sender may have up to W = ${w} packets on the way before an acknowledgement (ACK) comes back, instead of waiting a whole round trip for every packet. A lost packet is noticed when its timer (${timeout} ticks) runs out; ${mode === 'gbn' ? 'go-back-N then resends it and every packet after it, because its receiver throws away anything out of order' : 'selective repeat then resends only that packet, because its receiver keeps the packets that came early'}.`,
      -1,
      { N: n, W: w, timeout },
    );
    const result = simulate(s, (tk, events, line, vw) => {
      tick = tk;
      view = vw;
      t.snap(
        `Tick ${tk}: ${events.join('; ')}. ${vw.base > n ? 'Every packet is acknowledged.' : `The window now covers P${vw.base}–P${Math.min(n, vw.base + w - 1)}, ${plural(seqs.filter((q) => q >= vw.base && q < vw.next && !vw.acked[q]).length, 'packet')} sent and not yet acknowledged.`}`,
        line,
        { tick: tk, base: Math.min(vw.base, n + 1), next: vw.next, expected: vw.expected },
      );
    });
    const extra = result.sends - n;
    const stopWait = 2 * n;
    return t.finish(
      `All ${n} packets arrived in order after ${result.ticks} ticks with ${result.sends} sends – ${extra ? `${plural(extra, 'extra send')} to repair ${plural(result.timeouts, 'timeout')}` : 'no packet had to be sent twice'}. Stop-and-wait (W = 1) would need at least ${stopWait} ticks for ${n} packets even without losses; ${mode === 'gbn' ? 'selective repeat would resend fewer packets after a loss, at the price of a buffer at the receiver' : 'go-back-N would resend every packet after a loss, but needs no buffer at the receiver'}.`,
      mode === 'gbn' ? 6 : 5,
      { ticks: result.ticks, sends: result.sends, minimum: n, timeouts: result.timeouts },
    );
  },
};
