import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';
import { parseTurns, randomTurns, turnsField, turnsPanel } from './turns';

type Sem = 'empty' | 'full' | 'mutex';

export const PRODUCER_CONSUMER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'producer-consumer',
  legend: [
    { state: 'visited', label: 'Item in the buffer' },
    { state: 'new', label: 'Just put in' },
    { state: 'removed', label: 'Just taken out' },
    { state: 'compare', label: 'Asleep' },
    { state: 'active', label: 'Runs now' },
  ],
  help: 'P lets the producer make one item, C lets the consumer take one. A thread that is asleep cannot use its turn. The second version takes the mutex too early; run it with a full buffer.',
  fields: [
    {
      id: 'order',
      label: 'Version',
      kind: 'choice',
      default: 'right',
      options: [
        { id: 'right', label: 'Correct' },
        { id: 'wrong', label: 'Mutex first (bug)' },
      ],
    },
    turnsField('PPPPCCCCPC', 'P, C'),
    { id: 'size', label: 'Buffer size', kind: 'number', default: '3', min: 1, max: 8 },
  ],
  examples: [
    { label: 'The consumer comes too early', values: { turns: 'CPPCC' } },
    { label: 'Deadlock', values: { order: 'wrong', turns: 'PPPPCC' } },
  ],
  code: (v) => {
    const [a, b] = v['order'] === 'wrong' ? ['mutex', ''] : ['', 'mutex'];
    return [
      'producer:',
      `  wait(${a || 'empty'})`,
      `  wait(${b || 'empty'})`,
      '  buffer[in] ← item; in ← (in + 1) mod n',
      '  signal(mutex); signal(full)',
      'consumer:',
      `  wait(${a || 'full'})`,
      `  wait(${b || 'full'})`,
      '  item ← buffer[out]; out ← (out + 1) mod n',
      '  signal(mutex); signal(empty)',
    ];
  },
  random: (rand) => ({ turns: randomTurns(rand, 'PC', 12) }),
  run: (v) => {
    const turns = parseTurns(v['turns'], 'PC', 24);
    const n = parseOneInt(v['size'], 'the buffer size', 1, 8);
    const wrong = v['order'] === 'wrong';
    const buffer: (number | null)[] = Array.from({ length: n }, () => null);
    const sem: Record<Sem, number> = { empty: n, full: 0, mutex: 1 };
    /** What each thread waits for while it is asleep, and how many of its two waits are done. */
    const asleep: Record<string, Sem | null> = { P: null, C: null };
    const passed: Record<string, number> = { P: 0, C: 0 };
    let holder = '';
    let [into, out, made, taken] = [0, 0, 0, 0];
    let now = -1;
    let who = '';
    let mark = -1;
    let dead = false;
    const word = (x: string) => (x === 'P' ? 'The producer' : 'The consumer');
    const needs = (x: string): readonly [Sem, Sem] => {
      const own: Sem = x === 'P' ? 'empty' : 'full';
      return wrong ? ['mutex', own] : [own, 'mutex'];
    };
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'made', value: made },
        { label: 'taken', value: taken },
      ],
      panels: [
        turnsPanel(turns, now),
        {
          kind: 'cells',
          label: `buffer – ${plural(n, 'place')}`,
          cells: buffer.map((x, i) => ({
            id: i,
            value: x ?? '',
            state:
              i === mark ? (x === null ? 'removed' : 'new') : x === null ? 'default' : 'visited',
          })),
          pointers: [
            { index: into, label: 'in', tone: 'new', above: true },
            { index: out, label: 'out', tone: 'removed' },
          ],
        },
        {
          kind: 'cells',
          label: 'semaphores',
          cells: (['empty', 'full', 'mutex'] as const).map((s) => ({
            id: s,
            value: sem[s],
            caption: s,
            state: asleep['P'] === s || asleep['C'] === s ? 'compare' : 'default',
          })),
        },
        {
          kind: 'cells',
          label: 'threads',
          size: 96,
          cells: (['P', 'C'] as const).map((x) => ({
            id: x,
            value: x === 'P' ? 'producer' : 'consumer',
            caption: asleep[x] ? `asleep: ${asleep[x]}` : 'ready',
            state: asleep[x] ? 'compare' : x === who ? 'active' : 'default',
          })),
        },
      ],
    }));
    const vars = () => ({ empty: sem.empty, full: sem.full, mutex: sem.mutex });
    const say = (note: string, x: string, step: number) =>
      t.snap(note, (x === 'P' ? 0 : 5) + step, vars());

    t.snap(
      `Goal: a producer makes items, a consumer uses them, and a buffer with ${plural(n, 'place')} lies between them. "empty" counts the free places and "full" the items, so nobody writes into a full buffer or reads from an empty one. The mutex protects the buffer itself.`,
      -1,
      vars(),
    );
    /** Continues the operation of `x`; it may fall asleep. Waking up the other one continues that one. */
    const go = (x: string): void => {
      const waits = needs(x);
      while (passed[x] < 2) {
        const s = waits[passed[x]];
        if (sem[s] === 0) {
          asleep[x] = s;
          const why = {
            empty: 'there is no free place in the buffer',
            full: 'there is no item in the buffer',
            mutex: `the ${holder === 'P' ? 'producer' : 'consumer'} holds it`,
          }[s];
          say(
            `${word(x)} calls wait(${s}), but ${s} is 0: ${why}. It goes to sleep.`,
            x,
            passed[x] + 1,
          );
          return;
        }
        sem[s]--;
        if (s === 'mutex') holder = x;
        passed[x]++;
        say(
          `${word(x)} calls wait(${s}): ${sem[s] + 1} − 1 = ${sem[s]}. It may go on.`,
          x,
          passed[x],
        );
      }
      if (x === 'P') {
        made++;
        buffer[into] = made;
        mark = into;
        into = (into + 1) % n;
        say(`Item ${made} goes into place ${mark}. The next one will go into place ${into}.`, x, 3);
      } else {
        const item = buffer[out];
        buffer[out] = null;
        mark = out;
        out = (out + 1) % n;
        taken++;
        say(
          `The consumer takes item ${item} from place ${mark}. The oldest item always leaves first.`,
          x,
          3,
        );
      }
      mark = -1;
      passed[x] = 0;
      sem.mutex++;
      holder = '';
      const other = x === 'P' ? 'C' : 'P';
      const gives: Sem = x === 'P' ? 'full' : 'empty';
      sem[gives]++;
      const waitsFor = asleep[other];
      const wake = waitsFor !== null && sem[waitsFor] > 0;
      if (wake) asleep[other] = null;
      say(
        `${word(x)} gives the mutex back and calls signal(${gives}): ${gives} = ${sem[gives]}.${wake ? ` That wakes up the ${other === 'P' ? 'producer' : 'consumer'}.` : ''}`,
        x,
        4,
      );
      if (wake) {
        who = other;
        go(other);
      }
    };
    for (let i = 0; i < turns.length && !dead; i++) {
      now = i;
      who = turns[i];
      if (asleep[who]) t.snap(`${word(who)} is asleep and cannot use this turn.`, -1, vars());
      else go(who);
      dead = asleep['P'] !== null && asleep['C'] !== null;
    }
    who = '';
    if (!dead) now = turns.length;
    const left = buffer.filter((x) => x !== null).length;
    return t.finish(
      dead
        ? `Deadlock! The ${holder === 'P' ? 'producer' : 'consumer'} sleeps while it holds the mutex, and the other thread needs the mutex to wake it up. So wait for "empty" or "full" first and take the mutex last.`
        : `${plural(made, 'item')} made, ${taken} taken, ${left} still in the buffer. At every moment the number of items is between 0 and ${n}. ${wrong ? 'The bug did not show up this time; let the buffer run full.' : 'Nobody has to check again and again: whoever cannot go on sleeps until a signal comes.'}`,
      -1,
      { made, taken, deadlock: dead },
    );
  },
};
