import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellsPanel, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { Box, Message, clusterPanel, inColumn } from './cluster';

/** Seconds a consumer needs to process one message. */
const WORK = 2;
/** Seconds a crashed consumer needs to restart. */
const RESTART = 3;
/** Safety stop for the simulation clock. */
const MAX_TIME = 200;

const CODE = [
  'producer: queue.send(m)   ▸ kept until a consumer acknowledges it',
  'consumer: m ← queue.receive()   ▸ m is hidden for the visibility timeout',
  '  process(m)',
  '  ack(m)   ▸ only now does the queue delete m',
  'timeout over without an ack: m is visible again (redelivery)',
  'attempts(m) = max: move m to the dead-letter queue',
];

type Status = 'queued' | 'flight' | 'done' | 'dead';

interface Msg {
  readonly id: number;
  status: Status;
  attempts: number;
  /** When it becomes visible again if nobody acknowledges it. */
  deadline: number;
  /** Times the work was really done (more than once = a duplicate). */
  processed: number;
}

interface Consumer {
  readonly name: string;
  job: number;
  until: number;
  downUntil: number;
  crashed: boolean;
}

export const MESSAGE_QUEUE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'message-queue',
  legend: [
    { state: 'active', label: 'Message on its way / being processed' },
    { state: 'frontier', label: 'In flight: hidden, waiting for an ack' },
    { state: 'found', label: 'Acknowledged and deleted' },
    { state: 'compare', label: 'Processed more than once' },
    { state: 'removed', label: 'Crash, failure or dead letter' },
    { state: 'muted', label: 'Consumer down' },
  ],
  fields: [
    { id: 'messages', label: 'Messages', kind: 'number', default: '6', min: 2, max: 10 },
    { id: 'consumers', label: 'Consumers', kind: 'number', default: '2', min: 1, max: 3 },
    {
      id: 'crash',
      label: 'Consumer that crashes before its first ack (0 = none)',
      kind: 'number',
      default: '2',
      min: 0,
      max: 3,
    },
    {
      id: 'poison',
      label: 'Message that always fails (0 = none)',
      kind: 'number',
      default: '4',
      min: 0,
      max: 10,
    },
    { id: 'attempts', label: 'Max attempts', kind: 'number', default: '3', min: 1, max: 5 },
    {
      id: 'timeout',
      label: 'Visibility timeout (seconds)',
      kind: 'number',
      default: '4',
      min: 3,
      max: 9,
    },
  ],
  examples: [
    {
      label: 'A consumer crashes',
      values: { messages: '4', consumers: '2', crash: '1', poison: '0' },
    },
    {
      label: 'Poison message',
      values: { messages: '4', consumers: '1', crash: '0', poison: '2', attempts: '2' },
    },
  ],
  help: `Processing a message takes ${WORK} s. A crashing consumer does the work, dies before it can acknowledge, and restarts ${RESTART} s later. The poison message makes every consumer fail.`,
  code: () => CODE,
  random: (rand, v) => {
    const messages = randomInt(rand, 3, 8);
    const consumers = randomInt(rand, 1, 3);
    return {
      ...v,
      messages: String(messages),
      consumers: String(consumers),
      crash: String(rand() < 0.5 ? 0 : randomInt(rand, 1, consumers)),
      poison: String(rand() < 0.5 ? 0 : randomInt(rand, 1, messages)),
      attempts: String(randomInt(rand, 1, 4)),
      timeout: String(randomInt(rand, 3, 6)),
    };
  },
  run: (v) => {
    const n = parseOneInt(v['messages'], 'the number of messages', 2, 10);
    const k = parseOneInt(v['consumers'], 'the number of consumers', 1, 3);
    const crashAt = parseOneInt(v['crash'], 'the consumer that crashes', 0, 3);
    const poison = parseOneInt(v['poison'], 'the message that always fails', 0, 10);
    const max = parseOneInt(v['attempts'], 'the max attempts', 1, 5);
    const timeout = parseOneInt(v['timeout'], 'the visibility timeout', 3, 9);
    if (crashAt > k) throw new InputError(`There is no consumer C${crashAt}; there are only ${k}.`);
    if (poison > n) throw new InputError(`There is no message m${poison}; there are only ${n}.`);

    const msgs: Msg[] = Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      status: 'queued',
      attempts: 0,
      deadline: -1,
      processed: 0,
    }));
    const consumers: Consumer[] = Array.from({ length: k }, (_, i) => ({
      name: `C${i + 1}`,
      job: 0,
      until: -1,
      downUntil: -1,
      crashed: false,
    }));
    /** Visible messages, front first. */
    let queue: number[] = [];
    const dlq: number[] = [];
    let now = 0;
    let deliveries = 0;
    let flying: Message[] = [];
    let focus = 0;
    let focusState: VisualState = 'active';
    let produced = 0;
    const msg = (id: number) => msgs[id - 1];
    const acked = () => msgs.filter((m) => m.status === 'done').length;
    const inFlight = () => msgs.filter((m) => m.status === 'flight');
    const dupes = () => msgs.filter((m) => m.processed > 1);

    const row = (label: string, ids: readonly number[], caption: (id: number) => string) =>
      ({
        kind: 'cells',
        label,
        size: 46,
        cells: ids.length
          ? ids.map((id) => ({
              id,
              value: `m${id}`,
              caption: caption(id),
              state: id === focus ? focusState : tone(msg(id)),
            }))
          : [{ id: 'none', value: '', caption: 'empty', empty: true }],
      }) satisfies CellsPanel;
    const tone = (m: Msg): VisualState =>
      m.status === 'dead'
        ? 'removed'
        : m.processed > 1
          ? 'compare'
          : m.status === 'done'
            ? 'found'
            : m.status === 'flight'
              ? 'frontier'
              : 'default';

    const spots = inColumn(k, 360, 0, 90);
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'time', value: `${now} s` },
        { label: 'acknowledged', value: acked() },
        { label: 'deliveries', value: deliveries },
        { label: 'dead letters', value: dlq.length },
        { label: 'duplicates', value: dupes().length },
      ],
      panels: [
        clusterPanel(
          'producer → queue → consumers',
          [
            { id: 'P', x: -80, y: 0, label: 'producer', width: 92, sub: `${produced} sent` },
            {
              id: 'Q',
              x: 140,
              y: 0,
              label: 'queue',
              width: 80,
              sub: `${queue.length} visible · ${inFlight().length} hidden`,
            },
            {
              id: 'DLQ',
              x: 140,
              y: 130,
              label: 'dead letters',
              width: 110,
              sub: `${dlq.length}`,
              state: dlq.length ? 'removed' : undefined,
            },
            ...consumers.map((c, i): Box => ({
              id: c.name,
              ...spots[i],
              label: c.name,
              width: 70,
              sub:
                c.downUntil > now
                  ? `down until ${c.downUntil} s`
                  : c.job
                    ? `m${c.job} until ${c.until} s`
                    : 'idle',
              state: c.downUntil > now ? 'muted' : c.job ? 'active' : undefined,
            })),
          ],
          [
            { from: 'P', to: 'Q', directed: true },
            { from: 'Q', to: 'DLQ', directed: true, dashed: true },
            ...consumers.map((c) => ({
              from: 'Q',
              to: c.name,
              dashed: c.downUntil > now,
            })),
          ],
          flying,
        ),
        row('queue (visible, front first)', queue, (id) => `try ${msg(id).attempts + 1}`),
        row(
          'in flight (hidden until the timeout)',
          inFlight().map((m) => m.id),
          (id) => `until ${msg(id).deadline} s`,
        ),
        row('dead-letter queue', dlq, (id) => `${plural(msg(id).attempts, 'try', 'tries')}`),
        row(
          'times processed',
          msgs.map((m) => m.id),
          (id) => `${msg(id).processed}×`,
        ),
      ],
    }));

    const snap = (note: string, line: number, vars: Record<string, string | number> = {}) => {
      t.snap(note, line, { time: `${now} s`, ...vars });
      flying = [];
      focus = 0;
      focusState = 'active';
    };

    t.snap(
      `Goal: hand ${plural(n, 'message')} from a producer to ${plural(k, 'consumer')} without losing any, even when a consumer crashes. The queue keeps each message until a consumer acknowledges (acks) it. A received message is only hidden for ${timeout} s (the visibility timeout); without an ack it comes back – so a message may be processed twice, never zero times ("at least once").`,
      -1,
      { messages: n, consumers: k, 'visibility timeout': `${timeout} s`, 'max attempts': max },
    );
    produced = n;
    queue = msgs.map((m) => m.id);
    flying = [{ id: 'send', from: 'P', to: 'Q', label: `${n}`, at: 0.6 }];
    snap(
      `The producer sends m1 … m${n}. The queue stores them in order, and the producer can move on at once – it does not wait for any consumer.`,
      0,
      { queued: n },
    );

    const busy = () => consumers.some((c) => c.job) || inFlight().length > 0 || queue.length > 0;
    while (busy() && now <= MAX_TIME) {
      for (const c of consumers)
        if (c.downUntil === now)
          snap(`${now} s: ${c.name} has restarted and is ready for new messages.`, 1, {
            consumer: c.name,
          });

      for (const c of consumers) {
        if (!c.job || c.until !== now) continue;
        const m = msg(c.job);
        focus = m.id;
        c.job = 0;
        if (m.id === poison) {
          focusState = 'removed';
          snap(
            `${now} s: processing m${m.id} fails on ${c.name} (attempt ${m.attempts} of ${max}) – something in this message breaks every consumer. ${c.name} sends no ack, so m${m.id} stays hidden until ${m.deadline} s${m.attempts >= max ? ' – and that was its last attempt' : ' and then comes back'}.`,
            2,
            { message: `m${m.id}`, attempt: m.attempts },
          );
          continue;
        }
        m.processed++;
        if (c.name === `C${crashAt}` && !c.crashed) {
          c.crashed = true;
          c.downUntil = now + RESTART;
          focusState = 'removed';
          snap(
            `${now} s: ${c.name} finishes the work for m${m.id} (processed ${m.processed}×) – and crashes just before sending the ack! The queue cannot know the work was done, so m${m.id} stays hidden until ${m.deadline} s and will then be delivered again. ${c.name} is down until ${c.downUntil} s.`,
            2,
            { message: `m${m.id}`, processed: m.processed, 'down until': `${c.downUntil} s` },
          );
          continue;
        }
        m.status = 'done';
        focusState = m.processed > 1 ? 'compare' : 'found';
        flying = [
          { id: `ack${m.id}`, from: c.name, to: 'Q', label: 'ack', state: 'found', at: 0.5 },
        ];
        snap(
          `${now} s: ${c.name} processes m${m.id} and sends the ack, so the queue deletes it (${acked()} of ${n} done).${m.processed > 1 ? ` This was the ${ordinal(m.processed)} time m${m.id} was processed: the work happened twice. At-least-once delivery means consumers must be idempotent – e.g. remember the ids they have already handled.` : ''}`,
          3,
          { message: `m${m.id}`, processed: m.processed, acknowledged: acked() },
        );
      }

      for (const m of inFlight()) {
        if (m.deadline !== now || consumers.some((c) => c.job === m.id)) continue;
        focus = m.id;
        if (m.attempts >= max) {
          m.status = 'dead';
          dlq.push(m.id);
          focusState = 'removed';
          flying = [
            { id: `dlq${m.id}`, from: 'Q', to: 'DLQ', label: `m${m.id}`, state: 'removed' },
          ];
          snap(
            `${now} s: the timeout of m${m.id} runs out without an ack, and it has already had ${m.attempts} of ${max} attempts. Instead of trying forever, the queue moves it to the dead-letter queue, where a person can look at it. The other messages are not held up.`,
            5,
            { message: `m${m.id}`, attempts: m.attempts },
          );
          continue;
        }
        m.status = 'queued';
        queue = [...queue, m.id];
        focusState = 'frontier';
        snap(
          `${now} s: m${m.id} was received at ${m.deadline - timeout} s, but no ack came within ${timeout} s. It becomes visible again at the back of the queue for attempt ${m.attempts + 1} of ${max}: redelivery.`,
          4,
          { message: `m${m.id}`, 'next attempt': m.attempts + 1 },
        );
      }

      for (const c of consumers) {
        if (c.job || c.downUntil > now || !queue.length) continue;
        const m = msg(queue[0]);
        queue = queue.slice(1);
        m.status = 'flight';
        m.attempts++;
        m.deadline = now + timeout;
        c.job = m.id;
        c.until = now + WORK;
        deliveries++;
        focus = m.id;
        flying = [{ id: `m${m.id}`, from: 'Q', to: c.name, label: `m${m.id}`, at: 0.6 }];
        snap(
          `${now} s: ${c.name} receives m${m.id}${m.attempts > 1 ? ` (attempt ${m.attempts})` : ''}. The queue does not delete it – it hides it until ${now} + ${timeout} = ${m.deadline} s. ${c.name} needs ${WORK} s, so a healthy consumer acks at ${c.until} s, well in time.`,
          1,
          { message: `m${m.id}`, attempt: m.attempts, 'hidden until': `${m.deadline} s` },
        );
      }
      now++;
    }

    now--;
    const twice = dupes();
    return t.finish(
      `All ${plural(n, 'message')} are handled after ${now} s: ${acked()} acknowledged${dlq.length ? `, ${dlq.map((id) => `m${id}`).join(', ')} in the dead-letter queue after ${plural(max, 'attempt')}` : ''}. The queue made ${plural(deliveries, 'delivery', 'deliveries')} for ${plural(n, 'message')}. ${twice.length ? `${twice.map((m) => `m${m.id}`).join(', ')} ${twice.length === 1 ? 'was' : 'were'} processed twice because a consumer crashed between the work and the ack – nothing was lost, but the work must be safe to repeat.` : 'Nothing was processed twice this time, but a crash between the work and the ack would cause a duplicate.'}`,
      -1,
      {
        acknowledged: acked(),
        'dead letters': dlq.length,
        deliveries,
        duplicates: twice.length,
        seconds: now,
      },
    );
  },
};

function ordinal(n: number): string {
  return n === 2 ? 'second' : n === 3 ? 'third' : `${n}th`;
}
