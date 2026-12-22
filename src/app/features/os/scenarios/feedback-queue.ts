import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { ScenePanel, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { average, parseProcesses, processFields, randomProcesses } from './scheduler';
import { Timeline, fitTime } from './timeline';

const LEVELS = 3;

/** One longer job, then a new short one every 2 units. */
const STREAM = {
  arrivals: '0, 2, 4, 6, 8, 10, 12, 14',
  bursts: '6, 2, 2, 2, 2, 2, 2, 2',
  io: '0, 0, 0, 0, 0, 0, 0, 0',
};

const codeFor = (slices: readonly number[], boost: number): readonly string[] => [
  'new process: join Q1',
  'while processes are unfinished',
  '  p ← first process of the highest queue that is not empty',
  `  run p for at most its slice (${slices.map((s, i) => `Q${i + 1}: ${s}`).join(', ')})`,
  '  slice used up: move p one queue down',
  '  p waits for I/O: later it returns to the same queue',
  '  someone is in a higher queue: interrupt p',
  boost
    ? `  every ${boost} units: move everybody back to Q1`
    : '  (no boost: nobody moves up again)',
  'return averages',
];

const read = (v: FieldValues) => {
  const slice = parseOneInt(v['slice'], 'the slice of Q1', 1, 5);
  return {
    slices: Array.from({ length: LEVELS }, (_, i) => slice * 2 ** i),
    boost: parseOneInt(v['boost'], 'the boost interval', 0, 60),
    ioTime: parseOneInt(v['ioTime'], 'the length of an I/O wait', 1, 10),
  };
};

export const FEEDBACK_QUEUE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'feedback-queue',
  legend: [
    { state: 'active', label: 'Running now' },
    { state: 'pivot', label: 'Has run' },
    { state: 'default', label: 'Waiting' },
    { state: 'new', label: 'Waiting for I/O' },
    { state: 'compare', label: 'Chosen next' },
    { state: 'found', label: 'Finished' },
  ],
  help: 'The first number of each list belongs to P1, the second to P2, and so on. "Runs before I/O" is how long a process works before it waits for a key press or the disk; 0 means never. Each lower queue has a slice twice as long.',
  fields: [
    ...processFields('0, 1, 2', '14, 4, 6'),
    { id: 'io', label: 'Runs before I/O (0 = never)', kind: 'text', default: '0, 1, 0' },
    { id: 'ioTime', label: 'Length of an I/O wait', kind: 'number', default: '3', min: 1, max: 10 },
    { id: 'slice', label: 'Slice of Q1', kind: 'number', default: '2', min: 1, max: 5 },
    { id: 'boost', label: 'Boost every (0 = off)', kind: 'number', default: '0', min: 0, max: 60 },
  ],
  examples: [
    { label: 'A long job starves', values: STREAM },
    { label: 'The boost saves it', values: { ...STREAM, boost: '5' } },
  ],
  code: (v) => {
    const { slices, boost } = read(v);
    return codeFor(slices, boost);
  },
  random: (rand) => {
    const p = randomProcesses(rand);
    const n = p['arrivals'].split(',').length;
    const io = Array.from({ length: n }, () => Math.max(0, randomInt(rand, -2, 2)));
    return { ...p, io: io.join(', ') };
  },
  run: (v) => {
    const procs = parseProcesses(v);
    const n = procs.length;
    const { slices, boost, ioTime } = read(v);
    const io = parseInts(v['io'], { what: 'I/O values', maxCount: 8, lo: 0, hi: 20 });
    if (io.length !== n)
      throw new InputError(`Give one I/O value per process: ${n} expected, ${io.length} found.`);

    const line = new Timeline(procs.map((p) => p.name));
    const left = procs.map((p) => p.burst);
    const level = procs.map(() => 0);
    const used = procs.map(() => 0); // of the slice
    const untilIo = io.map((x) => x || Infinity);
    const inIo = procs.map(() => 0); // total time spent on I/O
    const finish: (number | null)[] = procs.map(() => null);
    const firstRun: (number | null)[] = procs.map(() => null);
    const queues: number[][] = slices.map(() => []);
    const readySince = procs.map((p) => p.arrival);
    let coming = procs
      .map((_, i) => i)
      .sort((a, b) => procs[a].arrival - procs[b].arrival || a - b);
    let away: { readonly pid: number; readonly back: number }[] = [];
    let running: number | null = null;
    let chosen = -1;
    let time = 0;
    let boosted = 0;

    const name = (i: number) => procs[i].name;
    const q = (l: number) => `Q${l + 1}`;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'time', value: time },
        {
          label: 'CPU',
          value:
            running === null
              ? finish.includes(null)
                ? 'free'
                : 'done'
              : `${name(running)} from ${q(level[running])}`,
        },
      ],
      panels: [
        line.panel(
          time,
          (i) => i === running,
          (i) => finish[i] !== null,
        ),
        ...queues.map((list, l): ScenePanel => ({
          kind: 'cells',
          label: `${q(l)} – slice ${slices[l]}`,
          size: 52,
          cells: list.map((i) => ({
            id: i,
            value: name(i),
            state: i === chosen ? 'compare' : 'default',
            caption: `${left[i]} left`,
          })),
        })),
        {
          kind: 'cells',
          label: 'waiting for I/O',
          size: 52,
          cells: away.map((a) => ({
            id: a.pid,
            value: name(a.pid),
            state: 'new',
            caption: `till ${a.back}`,
          })),
        },
        matrixPanel(
          'processes',
          procs.map((p, i) => [
            p.arrival,
            p.burst,
            left[i],
            q(level[i]),
            firstRun[i] === null ? '–' : firstRun[i]! - p.arrival,
            finish[i] === null ? '–' : finish[i]! - p.arrival,
          ]),
          (r) => (finish[r] !== null ? 'found' : r === running ? 'active' : undefined),
          {
            rows: procs.map((p) => p.name),
            cols: ['arr', 'need', 'left', 'queue', 'resp', 'turn'],
          },
        ),
      ],
    }));
    const snap = (note: string, at: number) =>
      t.snap(note, at, { time, running: running === null ? '–' : name(running) });
    const enqueue = (i: number, front = false) => {
      if (front) queues[level[i]].unshift(i);
      else queues[level[i]].push(i);
      readySince[i] = time;
    };
    /** Arrivals, finished I/O and the boost that are due by now. */
    const events = () => {
      if (boost && time > 0 && time % boost === 0 && boosted !== time) {
        boosted = time;
        const low = level.some((l, i) => l > 0 && finish[i] === null && procs[i].arrival < time);
        if (low) {
          const order = queues.flat();
          queues.forEach((list) => (list.length = 0));
          queues[0].push(...order);
          for (let i = 0; i < n; i++)
            if (finish[i] === null) {
              level[i] = 0;
              used[i] = 0;
            }
          snap(`Time ${time}: boost! Everybody moves back to Q1, so nobody is forgotten.`, 7);
        }
      }
      for (const i of coming.filter((x) => procs[x].arrival <= time)) {
        enqueue(i);
        snap(
          `Time ${time}: ${name(i)} arrives. Nothing is known about it yet, so it starts in the best queue, Q1.`,
          0,
        );
      }
      coming = coming.filter((x) => procs[x].arrival > time);
      for (const a of away.filter((x) => x.back <= time)) {
        away = away.filter((x) => x !== a);
        enqueue(a.pid);
        snap(
          `Time ${time}: the I/O of ${name(a.pid)} is done. It returns to ${q(level[a.pid])}.`,
          5,
        );
      }
    };
    const nextEvent = () =>
      Math.min(
        coming.length ? procs[coming[0]].arrival : Infinity,
        ...away.map((a) => a.back),
        boost ? (Math.floor(time / boost) + 1) * boost : Infinity,
      );

    t.snap(
      `Goal: quick answers for short and interactive work, without knowing the run times. Everybody starts in Q1. Whoever uses a whole time slice moves one queue down, so long jobs sink by themselves.`,
      -1,
      { processes: n },
    );
    events();
    while (finish.includes(null)) {
      if (running !== null && queues.slice(0, level[running]).some((list) => list.length)) {
        const p: number = running;
        running = null;
        enqueue(p, true);
        snap(
          `Somebody waits in a higher queue, so ${name(p)} is interrupted. It stays first in ${q(level[p])}.`,
          6,
        );
      }
      if (running === null) {
        const l = queues.findIndex((list) => list.length);
        if (l < 0) {
          const from = time;
          time = Math.min(
            coming.length ? procs[coming[0]].arrival : Infinity,
            ...away.map((a) => a.back),
          );
          snap(`From ${from} to ${time} nobody is ready, so the CPU is idle.`, 1);
          events();
          continue;
        }
        chosen = queues[l][0];
        snap(
          `The CPU is free. ${q(l)} is the highest queue with somebody in it, and ${name(chosen)} is first there.`,
          2,
        );
        running = queues[l].shift()!;
        line.add(running, readySince[running], time, 'default');
        firstRun[running] ??= time;
        chosen = -1;
      }
      const p: number = running;
      const slice = slices[level[p]];
      const dt = Math.min(left[p], slice - used[p], untilIo[p], nextEvent() - time);
      line.add(p, time, time + dt);
      time += dt;
      left[p] -= dt;
      used[p] += dt;
      untilIo[p] -= dt;
      snap(
        `${name(p)} runs from ${time - dt} to ${time}: ${used[p]} of its slice of ${slice} used, ${left[p]} left to do.`,
        3,
      );
      if (!left[p]) {
        finish[p] = time;
        running = null;
        snap(
          `${name(p)} is finished. Turnaround = ${time} − ${procs[p].arrival} = ${time - procs[p].arrival}.`,
          1,
        );
      } else if (!untilIo[p]) {
        running = null;
        used[p] = 0;
        untilIo[p] = io[p];
        away = [...away, { pid: p, back: time + ioTime }];
        inIo[p] += ioTime;
        line.add(p, time, time + ioTime, 'new');
        snap(
          `${name(p)} waits for I/O until ${time + ioTime}. It gave the CPU back, so it keeps its place in ${q(level[p])}.`,
          5,
        );
      } else if (used[p] >= slice) {
        running = null;
        used[p] = 0;
        const from = level[p];
        level[p] = Math.min(LEVELS - 1, from + 1);
        enqueue(p);
        snap(
          from === level[p]
            ? `${name(p)} used its whole slice again. It is already in the lowest queue and goes to its end.`
            : `${name(p)} used its whole slice of ${slice}, so it looks like a long job: down from ${q(from)} to ${q(level[p])}.`,
          4,
        );
      }
      events();
    }
    const turn = procs.map((p, i) => finish[i]! - p.arrival);
    const resp = procs.map((p, i) => firstRun[i]! - p.arrival);
    const waits = turn.map((x, i) => x - procs[i].burst - inIo[i]);
    const longest = waits.indexOf(Math.max(...waits));
    const end = time;
    return fitTime(
      t.finish(
        `All finished at time ${end}. Average response ${average(resp)}, average turnaround ${average(turn)}. ${name(longest)} waited longest for the CPU: ${plural(waits[longest], 'unit')}. Nobody had to guess a run time; the queues learned it from behaviour.`,
        8,
        {
          'avg response': average(resp),
          'avg turnaround': average(turn),
          waiting: waits.join(', '),
          runs: line.list().join(' · '),
        },
      ),
      end,
    );
  },
};
