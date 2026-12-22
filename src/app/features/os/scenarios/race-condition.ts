import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { Frame } from '../../../shared/player/frame';
import { Scene, SceneTracer, cellsPanel } from '../../../ui/scene-view/scene';
import { parseTurns, programPanel, randomTurns, turnsField, turnsPanel } from './turns';

const NAMES = ['A', 'B'];
const PLAIN = ['read', 'add 1', 'write'];
const LOCKED = ['lock', 'read', 'add 1', 'write', 'unlock'];

/** All orders in which two threads with three steps each can run. */
export const ORDERS: readonly string[] = (() => {
  const out: string[] = [];
  const go = (s: string, a: number, b: number): void => {
    if (!a && !b) out.push(s);
    if (a) go(`${s}A`, a - 1, b);
    if (b) go(`${s}B`, a, b - 1);
  };
  go('', 3, 3);
  return out;
})();

/** Final counter when both threads run `counter++` in this order without a lock. */
export function resultOf(order: string): number {
  let counter = 0;
  const pc = { A: 0, B: 0 };
  const reg = { A: 0, B: 0 };
  for (const x of order as Iterable<'A' | 'B'>) {
    const step = pc[x]++;
    if (step === 0) reg[x] = counter;
    if (step === 1) reg[x]++;
    if (step === 2) counter = reg[x];
  }
  return counter;
}

export const RACE_CONDITION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'race-condition',
  legend: [
    { state: 'active', label: 'Runs now' },
    { state: 'visited', label: 'Done' },
    { state: 'found', label: 'Right result' },
    { state: 'removed', label: 'Update lost' },
    { state: 'compare', label: 'Has to wait' },
  ],
  help: 'Type who takes the next step, for example ABABAB. When the order ends, A finishes first and then B.',
  fields: [
    {
      id: 'mode',
      label: 'Show',
      kind: 'choice',
      default: 'one',
      options: [
        { id: 'one', label: 'One order' },
        { id: 'all', label: 'Every order' },
        { id: 'lock', label: 'With a lock' },
      ],
    },
    turnsField('AABBBA', 'A, B'),
  ],
  examples: [
    { label: 'One after the other: fine', values: { turns: 'AAABBB', mode: 'one' } },
    { label: 'Same order with a lock', values: { turns: 'AABBBA', mode: 'lock' } },
  ],
  code: (v) =>
    v['mode'] === 'all'
      ? [
          'for each order of the 6 steps',
          '  counter ← 0',
          '  run the steps in this order',
          '  note the final counter',
        ]
      : v['mode'] === 'lock'
        ? [
            'each thread runs:',
            '  lock(m)                ▸ wait while the other has it',
            '  register ← counter',
            '  register ← register + 1',
            '  counter ← register',
            '  unlock(m)',
          ]
        : [
            'each thread runs counter++, which is really:',
            '  register ← counter',
            '  register ← register + 1',
            '  counter ← register',
          ],
  random: (rand) => ({ turns: randomTurns(rand, 'AB', 8) }),
  run: (v) =>
    v['mode'] === 'all' ? every() : one(parseTurns(v['turns'], 'AB', 20), v['mode'] === 'lock'),
};

function every(): Frame<Scene>[] {
  const results: number[] = [];
  let now = -1;
  const good = () => results.filter((r) => r === 2).length;
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'orders tried', value: `${results.length} of ${ORDERS.length}` },
      { label: 'result 2', value: good() },
      { label: 'result 1', value: results.length - good() },
    ],
    panels: [
      cellsPanel(
        'steps in this order',
        [...ORDERS[Math.max(0, now)]],
        now < 0
          ? {}
          : Object.fromEntries(
              [...ORDERS[now]].map((x, i) => [i, x === 'A' ? 'pivot' : 'frontier']),
            ),
        [],
        [...ORDERS[Math.max(0, now)]].map(
          (x, i, all) => PLAIN[all.slice(0, i).filter((y) => y === x).length],
        ),
      ),
      {
        kind: 'cells',
        label: 'final counter of every order',
        size: 34,
        cells: ORDERS.map((_, i) => ({
          id: i,
          value: results[i] ?? '',
          caption: `${i + 1}`,
          state: results[i] === undefined ? 'default' : results[i] === 2 ? 'found' : 'removed',
        })),
      },
    ],
  }));
  t.snap(
    'Goal: see every way in which two threads can run counter++ at the same time. Each needs three steps: read, add, write. There are 6! / (3! · 3!) = 20 orders, and the computer may choose any of them.',
    0,
  );
  ORDERS.forEach((order, i) => {
    now = i;
    results.push(resultOf(order));
    const ok = results[i] === 2;
    t.snap(
      `Order ${order}: the counter ends at ${results[i]}. ${ok ? 'One thread was completely finished before the other began, so both updates count.' : 'The second thread read the old value before the first had written, so one update is lost.'}`,
      3,
      { order, counter: results[i] },
    );
  });
  return t.finish(
    `Only ${good()} of ${ORDERS.length} orders give the right result 2. The program may work in a thousand tests and fail the next time. Such a bug is called a race condition; a lock makes sure that only one thread at a time does the three steps.`,
    3,
    { right: good(), wrong: results.length - good() },
  );
}

function one(turns: readonly string[], lock: boolean): Frame<Scene>[] {
  const lines = lock ? LOCKED : PLAIN;
  const pc = [0, 0];
  const reg: (number | null)[] = [null, null];
  let counter = 0;
  let owner = -1;
  let now = -1;
  let who = -1;
  let blocked = -1;
  let over = false;
  const order = [...turns];
  const t = new SceneTracer(() => ({
    chips: lock ? [{ label: 'lock', value: owner < 0 ? 'free' : `held by ${NAMES[owner]}` }] : [],
    panels: [
      turnsPanel(order, now),
      {
        kind: 'cells',
        label: 'memory and registers',
        cells: [
          {
            id: 'counter',
            value: counter,
            caption: 'counter',
            state: over ? (counter === 2 ? 'found' : 'removed') : 'default',
          },
          ...NAMES.map((name, k) => ({
            id: name,
            value: reg[k] ?? '–',
            caption: `reg ${name}`,
            state: k === who ? ('active' as const) : ('default' as const),
          })),
        ],
      },
      programPanel(
        NAMES,
        lines,
        (k) => pc[k],
        (k) => (k === blocked ? 'compare' : k === who ? 'active' : 'default'),
      ),
    ],
  }));
  t.snap(
    `Goal: two threads both run counter++, so the counter should go from 0 to 2. The computer does it in three small steps, and the other thread can run between any two of them.${lock ? ' A lock protects the steps.' : ''}`,
    -1,
    { counter },
  );
  const left = () => pc.some((p) => p < lines.length);
  for (let i = 0; left(); i++) {
    if (i >= order.length) {
      // the given order is over: finish whoever can go on
      const k = pc[0] < lines.length && !(lock && pc[0] === 0 && owner === 1) ? 0 : 1;
      order.push(NAMES[k]);
    }
    now = i;
    const k = NAMES.indexOf(order[i]);
    const me = NAMES[k];
    who = k;
    blocked = -1;
    const step = lines[pc[k]];
    const vars = () => ({ counter, 'register A': reg[0] ?? '–', 'register B': reg[1] ?? '–' });
    const line = pc[k] + 1;
    if (!step) {
      t.snap(`${me} is already finished, so nothing happens.`, -1, vars());
      continue;
    }
    if (step === 'lock') {
      if (owner >= 0) {
        blocked = k;
        t.snap(
          `${me} wants the lock, but ${NAMES[owner]} has it. ${me} has to wait.`,
          line,
          vars(),
        );
        continue;
      }
      owner = k;
      pc[k]++;
      t.snap(`The lock is free: ${me} takes it. Now nobody can disturb ${me}.`, line, vars());
      continue;
    }
    if (step === 'unlock') {
      owner = -1;
      pc[k]++;
      t.snap(`${me} gives the lock back.`, line, vars());
      continue;
    }
    const other = 1 - k;
    const inBetween = !lock && pc[other] > 0 && pc[other] < lines.length;
    pc[k]++;
    if (step === 'read') {
      reg[k] = counter;
      t.snap(
        `${me} reads the counter: ${counter}.${inBetween ? ` But ${NAMES[other]} is in the middle of its own update, so this value will soon be old!` : ''}`,
        line,
        vars(),
      );
    } else if (step === 'add 1') {
      reg[k] = reg[k]! + 1;
      t.snap(
        `${me} adds 1 in its own register: ${reg[k]! - 1} + 1 = ${reg[k]}. The counter in memory does not change yet.`,
        line,
        vars(),
      );
    } else {
      const lost = counter >= reg[k]!;
      const before = counter;
      counter = reg[k]!;
      t.snap(
        `${me} writes ${counter} into memory.${lost ? ` The counter was already ${before}: the update of ${NAMES[other]} is overwritten and lost.` : ''}`,
        line,
        vars(),
      );
    }
  }
  now = order.length;
  who = blocked = -1;
  over = true;
  return t.finish(
    counter === 2
      ? `The counter is 2, as it should be. ${lock ? 'With the lock this is true for every order.' : 'But that was luck: it depends on the order of the steps. Look at "Every order".'}`
      : 'The counter is 1 although it was increased twice. One update got lost, because both threads read the same old value. A lock prevents this.',
    -1,
    { counter },
  );
}
