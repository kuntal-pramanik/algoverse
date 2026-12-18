import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { average } from './scheduler';
import { parseVisitors, randomVisitors, visitorFields, waitingRoom } from './waiting-room';

type Rule = 'readers' | 'writers' | 'fair';

const CODE: Record<Rule, readonly string[]> = {
  readers: [
    'reader: enter if no writer is inside',
    '        else wait',
    'writer: enter if nobody is inside',
    '        else wait',
    'leave:  waiting readers go first, then a writer',
  ],
  writers: [
    'reader: enter if no writer is inside or waiting',
    '        else wait',
    'writer: enter if nobody is inside',
    '        else wait',
    'leave:  a waiting writer goes first, then the readers',
  ],
  fair: [
    'reader: enter if no writer is inside and nobody waits',
    '        else wait',
    'writer: enter if nobody is inside and nobody waits',
    '        else wait',
    'leave:  go on in order of arrival',
  ],
};

export const READERS_WRITERS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'readers-writers',
  legend: [
    { state: 'active', label: 'Inside' },
    { state: 'default', label: 'Waiting' },
    { state: 'new', label: 'Just came in' },
    { state: 'found', label: 'Finished' },
  ],
  help: 'Write R for a reader and W for a writer, in the order of the arrival times. Change the rule and look who has to wait.',
  fields: [
    {
      id: 'rule',
      label: 'Rule',
      kind: 'choice',
      default: 'readers',
      options: [
        { id: 'readers', label: 'Readers first' },
        { id: 'writers', label: 'Writers first' },
        { id: 'fair', label: 'In order' },
      ],
    },
    { id: 'kinds', label: 'Who comes (R, W)', kind: 'text', default: 'R, R, W, R, R, R' },
    ...visitorFields('0, 1, 2, 3, 5, 8', '4, 3, 2, 4, 4, 2'),
  ],
  examples: [
    {
      label: 'A reader starves',
      values: {
        rule: 'writers',
        kinds: 'W, R, W, W, W',
        arrivals: '0, 1, 2, 4, 7',
        stays: '3, 2, 3, 3, 3',
      },
    },
    { label: 'In order of arrival', values: { rule: 'fair' } },
  ],
  code: (v) => CODE[v['rule'] as Rule],
  random: (rand) => {
    const kinds = Array.from({ length: 7 }, () => (randomInt(rand, 0, 2) ? 'R' : 'W'));
    return { ...randomVisitors(rand, 7), kinds: kinds.join(', ') };
  },
  run: (v) => {
    const rule = v['rule'] as Rule;
    const kinds = [...(v['kinds'] ?? '').toUpperCase().replace(/[\s,;]+/g, '')];
    if (!kinds.length || kinds.some((k) => k !== 'R' && k !== 'W'))
      throw new InputError('Write only R (reader) and W (writer), e.g. R, R, W.');
    const visitors = parseVisitors(v, (i) => `${kinds[i] ?? '?'}${i + 1}`).map((x, i) => ({
      ...x,
      writes: kinds[i] === 'W',
    }));
    if (kinds.length !== visitors.length)
      throw new InputError(
        `There are ${kinds.length} letters but ${visitors.length} arrival times. Give everybody one value in each list.`,
      );
    const name = (i: number) => visitors[i].name;
    const names = (list: readonly number[]) => list.map(name).join(', ');
    const writes = (i: number) => visitors[i].writes;

    return waitingRoom(visitors, {
      goal: `Goal: many threads may read the same data at the same time, but a writer must be alone. ${
        {
          readers: 'Readers first: a reader only waits for a writer who is inside.',
          writers: 'Writers first: as soon as a writer waits, no new reader comes in.',
          fair: 'In order: nobody may overtake anybody.',
        }[rule]
      }`,
      place: 'inside',
      admit: (queue, inside) => {
        if (inside.some(writes)) return [];
        const readers = queue.filter((i) => !writes(i));
        const writer = inside.length ? [] : queue.filter(writes).slice(0, 1);
        if (rule === 'readers') return readers.length ? readers : writer;
        if (rule === 'writers') return queue.some(writes) ? writer : readers;
        if (queue.length && writes(queue[0])) return inside.length ? [] : [queue[0]];
        const stop = queue.findIndex(writes);
        return stop < 0 ? queue : queue.slice(0, stop);
      },
      chips: (queue, inside) => [
        { label: 'reading', value: inside.filter((i) => !writes(i)).length },
        { label: 'writing', value: inside.filter(writes).length },
        { label: 'waiting', value: queue.length },
      ],
      arrive: (i, entered, inside, queue) => {
        if (entered)
          return writes(i)
            ? `${name(i)} wants to write. Nobody is inside, so it goes in alone.`
            : `${name(i)} wants to read. ${inside.length ? `${names(inside)} only read too, so it can join them.` : 'Nobody writes, so it goes in.'}`;
        if (inside.some(writes))
          return `${name(i)} has to wait, because ${names(inside)} is writing.`;
        if (writes(i))
          return `${name(i)} wants to write but must be alone. It waits for ${names(inside)}.`;
        return `${name(i)} wants to read, and only readers are inside. But ${names(rule === 'writers' ? queue.filter(writes) : queue)} waits already and goes first.`;
      },
      leave: (i, next, queue) =>
        `${name(i)} leaves. ${
          next.length
            ? `Now ${names(next)} can go in.`
            : queue.length
              ? `${names(queue)} must keep waiting.`
              : 'Nobody is waiting.'
        }`,
      line: (i, what) => (what === 'leave' ? 4 : (writes(i) ? 2 : 0) + (what === 'wait' ? 1 : 0)),
      summary: (waits) => {
        const of = (w: boolean) => waits.filter((_, i) => !!writes(i) === w);
        const avg = (w: boolean) => (of(w).length ? average(of(w)) : '–');
        return `Readers waited ${avg(false)} on average, writers ${avg(true)}. ${
          {
            readers: 'If readers keep coming, a writer may never get in: it starves.',
            writers: 'If writers keep coming, the readers starve.',
            fair: 'Nobody can starve, but fewer readers work at the same time.',
          }[rule]
        }`;
      },
    });
  },
};
