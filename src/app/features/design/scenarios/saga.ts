import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { Box, Link, Message, clusterPanel, inRow } from './cluster';

type Mode = 'orchestration' | 'choreography';
type StepState = 'waiting' | 'running' | 'done' | 'failed' | 'undone';

interface Step {
  readonly name: string;
  readonly short: string;
  readonly act: string;
  readonly undo: string;
  readonly tag: string;
  readonly failure: string;
  readonly event: string;
}

const NIGHT = 90;
const FLIGHT = 150;

const steps = (nights: number): Step[] => {
  const total = NIGHT * nights + FLIGHT;
  return [
    {
      name: 'Order',
      short: 'order',
      act: 'create order #17 (status: pending)',
      undo: 'mark order #17 as cancelled',
      tag: 'cancel order',
      failure: 'the order cannot be saved',
      event: 'OrderCreated',
    },
    {
      name: 'Payment',
      short: 'pay',
      act: `charge €${total} to the card`,
      undo: `refund €${total}`,
      tag: `refund €${total}`,
      failure: 'the card is declined',
      event: 'Paid',
    },
    {
      name: 'Hotel',
      short: 'hotel',
      act: `book ${plural(nights, 'night')} (€${NIGHT * nights})`,
      undo: 'cancel the hotel booking',
      tag: 'cancel hotel',
      failure: 'no rooms are left',
      event: 'HotelBooked',
    },
    {
      name: 'Flight',
      short: 'flight',
      act: `book seat 14C (€${FLIGHT})`,
      undo: 'release seat 14C',
      tag: 'free seat',
      failure: 'the flight is full',
      event: 'FlightBooked',
    },
    {
      name: 'Email',
      short: 'email',
      act: 'send the confirmation e-mail',
      undo: '(nothing – it is the last step)',
      tag: '',
      failure: 'the mail server is down',
      event: 'Confirmed',
    },
  ];
};

const CODE: Record<Mode, readonly string[]> = {
  orchestration: [
    'for each step i: the orchestrator sends "do step i"',
    '  the service does it in its own local transaction, replies ok',
    '  push the step’s compensation (undo) on a stack',
    '  step fails: its local transaction rolls back by itself',
    'undo the finished steps in reverse order (pop the stack)',
    '  a compensation is retried until it succeeds',
    'all steps done: the saga is complete',
  ],
  choreography: [
    'each service listens for the event of the step before it',
    '  on that event: do the work locally, publish "<step> done"',
    '  each service remembers how to undo its own work',
    '  step fails: publish "<step> failed"',
    'a service that already did its part hears it and compensates',
    '  then it publishes "<step> undone" for the one before it',
    'last event "Confirmed": the saga is complete',
  ],
};

const STATE: Record<StepState, VisualState | undefined> = {
  waiting: undefined,
  running: 'active',
  done: 'sorted',
  failed: 'removed',
  undone: 'swap',
};

export const SAGA: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'saga',
  legend: [
    { state: 'active', label: 'Step running / message' },
    { state: 'sorted', label: 'Step done' },
    { state: 'removed', label: 'Step failed' },
    { state: 'swap', label: 'Compensated (undone)' },
    { state: 'pivot', label: 'Orchestrator / event bus' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Who drives the steps',
      kind: 'choice',
      default: 'orchestration',
      options: [
        { id: 'orchestration', label: 'Orchestration' },
        { id: 'choreography', label: 'Choreography' },
      ],
    },
    {
      id: 'fail',
      label: 'Step that fails',
      kind: 'select',
      default: 'flight',
      options: [
        { id: 'none', label: 'None' },
        { id: 'pay', label: 'Payment' },
        { id: 'hotel', label: 'Hotel' },
        { id: 'flight', label: 'Flight' },
      ],
    },
    { id: 'nights', label: 'Hotel nights', kind: 'number', default: '2', min: 1, max: 7 },
  ],
  examples: [
    { label: 'Everything works', values: { mode: 'orchestration', fail: 'none' } },
    { label: 'Hotel full, choreography', values: { mode: 'choreography', fail: 'hotel' } },
  ],
  help: 'A trip booking spread over five services, each with its own database. There is no shared transaction: every step commits locally and has an undo action (a compensation). A night costs €90, the flight €150.',
  code: (v) => CODE[modeOf(v['mode'])],
  random: (rand, v) => ({
    ...v,
    mode: rand() < 0.5 ? 'orchestration' : 'choreography',
    fail: ['none', 'pay', 'hotel', 'flight'][randomInt(rand, 0, 3)],
    nights: String(randomInt(rand, 1, 7)),
  }),
  run: (v) => {
    const mode = modeOf(v['mode']);
    const nights = parseOneInt(v['nights'], 'the number of nights', 1, 7);
    const list = steps(nights);
    const failAt = list.findIndex((s) => s.short === v['fail']);
    const state: StepState[] = list.map(() => 'waiting');
    const stack: number[] = [];
    let flying: Message[] = [];
    let messages = 0;
    let undone = 0;
    const orch = mode === 'orchestration';

    const spots = inRow(list.length, 0, orch ? 110 : 40, 130);
    const t = new SceneTracer(() => {
      const boxes: Box[] = list.map((s, i) => ({
        id: s.name,
        ...spots[i],
        label: s.name,
        width: 92,
        sub: state[i],
        state: STATE[state[i]],
      }));
      const links: Link[] = [];
      if (orch) {
        boxes.push({ id: 'O', x: 0, y: -50, label: 'orchestrator', width: 128, state: 'pivot' });
        for (const s of list) links.push({ from: 'O', to: s.name });
      } else {
        for (let i = 0; i + 1 < list.length; i++)
          links.push({ from: list[i].name, to: list[i + 1].name, directed: true });
      }
      return {
        chips: [
          { label: 'steps done', value: state.filter((s) => s === 'done').length },
          { label: 'compensations', value: undone },
          { label: 'messages', value: messages },
        ],
        panels: [
          clusterPanel(
            orch ? 'orchestrator and services' : 'services reacting to events',
            boxes,
            links,
            flying,
            26,
          ),
          cellsPanel(
            'steps (state below)',
            list.map((s) => s.name),
            Object.fromEntries(state.map((s, i) => [i, STATE[s]])),
            [],
            state,
          ),
          cellsPanel(
            'undo stack (top = undone first)',
            stack.length ? [...stack].reverse().map((i) => list[i].tag) : ['empty'],
            stack.length ? { 0: 'pivot' } : { 0: 'muted' },
            stack.length ? [{ index: 0, label: 'top', tone: 'pivot' }] : [],
            stack.length ? [...stack].reverse().map((i) => list[i].name) : [''],
          ),
        ],
      };
    });
    const send = (
      from: string,
      to: string,
      label: string,
      at: number,
      id: string,
      st: VisualState = 'active',
    ): void => {
      flying = [{ id, from, to, label, at, state: st }];
      messages++;
    };

    t.snap(
      `Goal: book a whole trip – order, payment, hotel, flight, e-mail – across ${list.length} services that each own their database. One big transaction would lock all of them; a saga instead runs ${list.length} small local transactions and, if one fails, undoes the finished ones with compensations. ${orch ? 'Here an orchestrator tells each service what to do.' : 'Here nobody is in charge: each service reacts to the event of the one before it.'}`,
      -1,
      { steps: list.length, failing: failAt >= 0 ? list[failAt].name : 'none' },
    );

    let failed = -1;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (orch) send('O', s.name, s.short, 0.5, `do${i}`);
      else if (i > 0) send(list[i - 1].name, s.name, list[i - 1].event, 0.6, `ev${i}`);
      else flying = [];
      state[i] = 'running';
      t.snap(
        orch
          ? `The orchestrator sends "do ${s.short}" to ${s.name}: ${s.act}.`
          : i === 0
            ? `The customer submits the booking. ${s.name} starts: ${s.act}.`
            : `${s.name} hears the event ${list[i - 1].event} and starts its own step: ${s.act}.`,
        orch ? 0 : 1,
        { step: i + 1, service: s.name },
      );
      if (i === failAt) {
        state[i] = 'failed';
        failed = i;
        if (orch) send(s.name, 'O', 'fail', 0.5, `re${i}`, 'removed');
        else if (i > 0)
          send(s.name, list[i - 1].name, `${s.name}Failed`, 0.4, `ev-f${i}`, 'removed');
        t.snap(
          `${s.name} fails: ${s.failure}. Its own local transaction rolls back, so ${s.name} itself changed nothing. But ${plural(i, 'earlier step')} already committed${
            i
              ? ` (${list
                  .slice(0, i)
                  .map((x) => x.name)
                  .join(', ')})`
              : ''
          } – ${i === 1 ? 'it' : 'they'} cannot be rolled back any more, only compensated.`,
          3,
          { failed: s.name, toUndo: i },
        );
        break;
      }
      state[i] = 'done';
      const last = i === list.length - 1;
      if (!last) stack.push(i);
      if (orch) send(s.name, 'O', 'ok', 0.5, `re${i}`, 'sorted');
      t.snap(
        last
          ? `${s.name} commits ${orch ? 'and answers ok' : `and publishes ${s.event}`}. It is the last step, so it needs no undo: nothing after it can fail.`
          : orch
            ? `${s.name} commits its local transaction and answers ok. The orchestrator pushes "${s.undo}" on its undo stack, in case a later step fails.`
            : `${s.name} commits locally and publishes ${s.event}. It remembers how to undo its work: ${s.undo}.`,
        2,
        { done: i + 1, stack: stack.length },
      );
    }
    flying = [];

    if (failed < 0) {
      return t.finish(
        `The saga is complete: all ${list.length} steps committed, ${messages} messages, no compensation needed. In between, other users could already see a paid order without a flight – sagas give up isolation in exchange for not locking five databases.`,
        6,
        { result: 'complete', messages, compensations: 0 },
      );
    }

    if (stack.length === 0) {
      return t.finish(
        `The very first step failed, so nothing needs undoing. The booking is rejected after ${plural(messages, 'message')}.`,
        4,
        { result: 'rejected', messages, compensations: 0 },
      );
    }

    t.snap(
      `Now compensate, newest first: ${[...stack]
        .reverse()
        .map((i) => list[i].name)
        .join(
          ' → ',
        )}. Reverse order matters: a later step may build on an earlier one, so it is unwound first – like popping a stack.`,
      4,
      { toUndo: stack.length },
    );
    let prev = list[failed].name;
    while (stack.length) {
      const i = stack.pop()!;
      const s = list[i];
      if (orch) send('O', s.name, 'undo', 0.5, `undo${i}`, 'swap');
      else
        send(
          prev,
          s.name,
          `${prev}${prev === list[failed].name ? 'Failed' : 'Undone'}`,
          0.6,
          `ev-u${i}`,
          'swap',
        );
      state[i] = 'undone';
      undone++;
      t.snap(
        orch
          ? `The orchestrator pops "${s.undo}" and sends it to ${s.name}, which does it in a new local transaction. A compensation must not fail for good: it is retried until it succeeds.`
          : `${s.name} hears that ${prev} ${prev === list[failed].name ? 'failed' : 'was undone'} and compensates: ${s.undo}. Then it publishes ${s.name}Undone.`,
        4,
        { undoing: s.name, left: stack.length },
      );
      prev = s.name;
    }
    flying = [];
    return t.finish(
      `The saga is rolled back: ${list[failed].name} failed, and ${plural(undone, 'finished step')} ${undone === 1 ? 'was' : 'were'} compensated in reverse order. ${messages} messages in all. ${failed > 1 ? 'The customer was charged and then refunded' : 'The order exists, marked as cancelled'} – a compensation does not erase history, it adds a new action that cancels the effect.`,
      5,
      { result: 'compensated', messages, compensations: undone },
    );
  },
};

function modeOf(text: string | undefined): Mode {
  return text === 'choreography' ? text : 'orchestration';
}
