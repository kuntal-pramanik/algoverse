import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { plural } from '../../../ui/scene-view/scene';
import { parseVisitors, randomVisitors, visitorFields, waitingRoom } from './waiting-room';

export const SEMAPHORE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'semaphore',
  legend: [
    { state: 'active', label: 'Inside' },
    { state: 'default', label: 'Waiting (asleep)' },
    { state: 'new', label: 'Just came in' },
    { state: 'found', label: 'Finished' },
  ],
  help: 'With 1 permit the semaphore is a mutex: only one thread at a time. A negative counter tells how many threads are asleep.',
  fields: [
    ...visitorFields('0, 1, 2, 3, 8', '5, 4, 3, 2, 2'),
    { id: 'permits', label: 'Permits', kind: 'number', default: '1', min: 1, max: 5 },
  ],
  examples: [
    { label: 'Two permits', values: { permits: '2' } },
    { label: 'Everybody at once', values: { arrivals: '0, 0, 0, 0', stays: '2, 2, 2, 2' } },
  ],
  code: () => [
    'wait(s):                         ▸ also called P or lock',
    '  s.count ← s.count − 1',
    '  if s.count < 0: join s.queue and sleep',
    'critical section',
    'signal(s):                       ▸ also called V or unlock',
    '  s.count ← s.count + 1',
    '  if s.count ≤ 0: wake the first thread in s.queue',
  ],
  random: (rand) => ({ ...randomVisitors(rand, 6), permits: String(randomInt(rand, 1, 3)) }),
  run: (v) => {
    const threads = parseVisitors(v, (i) => `T${i + 1}`);
    const permits = parseOneInt(v['permits'], 'the number of permits', 1, 5);
    const name = (i: number) => threads[i].name;
    const mutex = permits === 1;
    const count = (inside: number, waiting: number) => permits - inside - waiting;
    return waitingRoom(threads, {
      goal: `Goal: let at most ${plural(permits, 'thread')} at a time use something they share. ${mutex ? 'A mutex is like a room with one key.' : `A semaphore is a counter of free places, here ${permits}.`} Who finds no place goes to sleep in a queue and is woken up later, so no CPU time is wasted.`,
      place: 'critical section',
      admit: (queue, inside) => queue.slice(0, Math.max(0, permits - inside.length)),
      chips: (queue, inside) => [{ label: 'count', value: count(inside.length, queue.length) }],
      arrive: (i, entered, inside, queue) => {
        const before = count(inside.length, queue.length);
        return `${name(i)} calls wait: ${before} − 1 = ${before - 1}. ${
          entered
            ? `Not negative, so ${name(i)} goes in.`
            : `Negative, so ${name(i)} goes to sleep in the queue${queue.length ? ` behind ${queue.map(name).join(', ')}` : ''}.`
        }`;
      },
      leave: (i, next) =>
        next.length
          ? `${name(i)} calls signal. Somebody is waiting, so ${next.map(name).join(', ')} is woken up and takes the free place.`
          : `${name(i)} calls signal and leaves. Nobody is waiting, so the place stays free.`,
      line: (_, what) => ({ enter: 3, wait: 2, leave: 6 })[what],
      summary: () =>
        `Never more than ${plural(permits, 'thread')} inside, and the queue is served in order of arrival. ${mutex ? 'Every lock must be given back, or all the others sleep forever.' : 'With several permits the threads inside still need a mutex for data that they change together.'}`,
    });
  },
};
