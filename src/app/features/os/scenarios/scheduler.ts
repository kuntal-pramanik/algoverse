import { FieldValues, ScenarioField } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { LegendItem, VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { SpanDatum } from '../../../ui/span-chart/span-chart';
import { fitTime } from './timeline';

export interface Process {
  readonly name: string;
  readonly arrival: number;
  readonly burst: number;
  /** 1 is the most important. */
  readonly priority: number;
}

/** What a pseudocode line does; the simulation highlights lines by this name. */
type Step =
  'loop' | 'admit' | 'idle' | 'pick' | 'switch' | 'run' | 'age' | 'preempt' | 'done' | 'end';

/** Everything that makes one scheduler different from the others. */
export interface Policy {
  readonly goal: string;
  readonly program: readonly (readonly [step: Step, text: string])[];
  /** Who goes first: the smallest value. Without it the queue order decides. */
  readonly key?: 'left' | 'priority';
  /** A better process takes the CPU away from the running one. */
  readonly preemptive?: boolean;
  /** Longest time on the CPU before the next one gets a turn. */
  readonly quantum?: number;
  /** Time lost whenever the CPU changes to another process. */
  readonly switchCost?: number;
  /** Waiting this long improves the priority by one; 0 is off. */
  readonly age?: number;
  /** What to take away, added to the summary. */
  readonly lesson: string;
}

export interface Slice {
  readonly pid: number;
  readonly from: number;
  readonly to: number;
  /** Time spent switching to the process, not running it. */
  readonly overhead?: boolean;
}

export interface Schedule {
  readonly frames: Frame<Scene>[];
  readonly slices: readonly Slice[];
  readonly waiting: readonly number[];
  readonly turnaround: readonly number[];
  readonly response: readonly number[];
  readonly switches: number;
}

export const average = (list: readonly number[]): number =>
  Number((list.reduce((a, b) => a + b, 0) / list.length).toFixed(2));

export const codeOf = (p: Policy): readonly string[] => p.program.map(([, text]) => text);

export const SCHEDULE_LEGEND: readonly LegendItem[] = [
  { state: 'active', label: 'Running now' },
  { state: 'pivot', label: 'Has run' },
  { state: 'default', label: 'Waiting' },
  { state: 'compare', label: 'Chosen next' },
  { state: 'found', label: 'Finished' },
];

export const SCHEDULE_HELP =
  'The first number of each list belongs to P1, the second to P2, and so on. In the table, "arr" is the arrival time, "wait" the time in the queue, "turn" the turnaround time (finish − arrival) and "resp" the response time (first run − arrival).';

/** Form fields for up to eight processes. */
export const processFields = (
  arrivals: string,
  bursts: string,
  priorities?: string,
): ScenarioField[] => {
  const fields: ScenarioField[] = [
    { id: 'arrivals', label: 'Arrival times', kind: 'text', default: arrivals },
    { id: 'bursts', label: 'Run times', kind: 'text', default: bursts },
  ];
  if (priorities !== undefined)
    fields.push({
      id: 'priorities',
      label: 'Priorities (1 = most important)',
      kind: 'text',
      default: priorities,
    });
  return fields;
};

export function parseProcesses(v: FieldValues): Process[] {
  const arrivals = parseInts(v['arrivals'], { what: 'arrival times', maxCount: 8, lo: 0, hi: 60 });
  const n = arrivals.length;
  const same = (id: string, what: string, hi: number): number[] => {
    const list = parseInts(v[id], { what, maxCount: 8, lo: 1, hi });
    if (list.length !== n)
      throw new InputError(
        `Give every process one value in each list: there are ${n} arrival times but ${list.length} ${what}.`,
      );
    return list;
  };
  const bursts = same('bursts', 'run times', 20);
  const priorities = v['priorities'] === undefined ? null : same('priorities', 'priorities', 9);
  return arrivals.map((arrival, i) => ({
    name: `P${i + 1}`,
    arrival,
    burst: bursts[i],
    priority: priorities?.[i] ?? 1,
  }));
}

export function randomProcesses(rand: () => number, withPriorities = false): FieldValues {
  const n = randomInt(rand, 4, 6);
  const list = (lo: number, hi: number) => Array.from({ length: n }, () => randomInt(rand, lo, hi));
  const arrivals = list(0, 9).sort((a, b) => a - b);
  return {
    arrivals: arrivals.map((a) => a - arrivals[0]).join(', '),
    bursts: list(1, 8).join(', '),
    ...(withPriorities ? { priorities: list(1, 5).join(', ') } : {}),
  };
}

/**
 * Runs the processes on one CPU. Time jumps from event to event: an arrival, the end of a process or
 * time slice, or a priority that improves. At the same moment a new arrival enters the queue before
 * a process that was interrupted.
 */
export function schedule(procs: readonly Process[], policy: Policy): Schedule {
  const { key, preemptive = false, quantum = Infinity, switchCost = 0, age = 0 } = policy;
  const n = procs.length;
  const left = procs.map((p) => p.burst);
  const waited = procs.map(() => 0);
  const firstRun: (number | null)[] = procs.map(() => null);
  const finish: (number | null)[] = procs.map(() => null);
  const slices: Slice[] = [];
  let coming = procs.map((_, i) => i).sort((a, b) => procs[a].arrival - procs[b].arrival || a - b);
  let queue: number[] = [];
  let running: number | null = null;
  let chosen = -1; // highlighted in the queue
  let ended = -1; // highlighted in the table
  let previous = -1;
  let used = 0; // of the current time slice
  let switches = 0;
  let time = 0;
  let over = false;

  const name = (i: number) => procs[i].name;
  const names = (list: readonly number[]) => list.map(name).join(', ');
  const priority = (i: number) =>
    age ? Math.max(1, procs[i].priority - Math.floor(waited[i] / age)) : procs[i].priority;
  const rank = (i: number) => (key === 'left' ? left[i] : key === 'priority' ? priority(i) : 0);
  const rankName = key === 'priority' ? 'priority' : preemptive ? 'time left' : 'run time';
  const turnaround = (i: number) => finish[i]! - procs[i].arrival;
  const line = (step: Step) => policy.program.findIndex(([s]) => s === step);
  const best = () =>
    key
      ? [...queue].sort(
          (a, b) => rank(a) - rank(b) || procs[a].arrival - procs[b].arrival || a - b,
        )[0]
      : queue[0];

  /** Run and waiting bars of one process up to now. */
  const bars = (pid: number): SpanDatum[] => {
    const out: SpanDatum[] = [];
    const add = (from: number, to: number, state: VisualState) => {
      if (to > from)
        out.push({
          id: `${name(pid)}@${from}`,
          label: state === 'default' ? '' : String(to - from),
          from,
          to,
          state,
          row: pid,
        });
    };
    let at = procs[pid].arrival;
    for (const s of slices) {
      if (s.pid !== pid) continue;
      const current = running === pid && s === slices[slices.length - 1];
      const ran = finish[pid] !== null ? 'found' : current ? 'active' : 'pivot';
      add(at, s.from, 'default');
      add(s.from, s.to, s.overhead ? 'removed' : ran);
      at = s.to;
    }
    if (finish[pid] === null) add(at, time, 'default');
    return out;
  };

  const byPriority = key === 'priority';
  const cols = ['arr', 'need', 'left', ...(byPriority ? ['prio'] : []), 'wait', 'turn', 'resp'];
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'time', value: time },
      { label: 'CPU', value: running === null ? (over ? 'done' : 'free') : name(running) },
      { label: 'switches', value: switches },
    ],
    panels: [
      {
        kind: 'spans' as const,
        label: 'timeline',
        min: 0,
        max: time,
        now: time,
        rows: procs.map((p) => p.name),
        spans: procs.flatMap((_, i) => bars(i)),
      },
      {
        kind: 'cells' as const,
        label: 'ready queue',
        size: 52,
        cells: queue.map((i) => ({
          id: i,
          value: name(i),
          state: i === chosen ? ('compare' as const) : ('default' as const),
          caption: byPriority ? `prio ${priority(i)}` : `${left[i]} left`,
        })),
      },
      matrixPanel(
        'processes',
        procs.map((p, i) => [
          p.arrival,
          p.burst,
          left[i],
          ...(byPriority ? [priority(i)] : []),
          finish[i] === null ? '–' : turnaround(i) - p.burst,
          finish[i] === null ? '–' : turnaround(i),
          firstRun[i] === null ? '–' : firstRun[i]! - p.arrival,
        ]),
        (r, c) => {
          if (over || r === ended) return 'found';
          if (r === running) return 'active';
          return cols[c] === 'prio' && priority(r) < procs[r].priority ? 'new' : undefined;
        },
        { rows: procs.map((p) => p.name), cols },
      ),
    ],
  }));
  const snap = (note: string, step: Step) =>
    t.snap(note, line(step), {
      time,
      running: running === null ? '–' : name(running),
      queue: names(queue) || 'empty',
      ...(quantum < Infinity && running !== null ? { 'slice used': `${used} of ${quantum}` } : {}),
    });

  const pass = (dt: number) => {
    time += dt;
    for (const q of queue) waited[q] += dt;
  };

  /** Moves everybody who has arrived by now into the ready queue. */
  const admit = (): boolean => {
    const fresh = coming.filter((i) => procs[i].arrival <= time);
    if (!fresh.length) return false;
    coming = coming.filter((i) => procs[i].arrival > time);
    queue.push(...fresh);
    const who = fresh
      .map(
        (i) =>
          `${name(i)} (needs ${procs[i].burst}${byPriority ? `, priority ${procs[i].priority}` : ''})`,
      )
      .join(', ');
    const stays =
      running !== null && !preemptive && used < quantum
        ? ` ${name(running)} keeps the CPU: a new arrival does not interrupt it.`
        : '';
    snap(
      `Time ${time}: ${who} ${fresh.length > 1 ? 'arrive and join' : 'arrives and joins'} the ready queue.${stays}`,
      'admit',
    );
    return true;
  };

  /** Gives the free CPU to the next process. */
  const pick = (): number => {
    const p = best();
    const rest = queue.filter((i) => i !== p);
    const tie = rest.some((i) => rank(i) === rank(p));
    let why: string;
    if (!rest.length) why = `${name(p)} is the only one waiting`;
    else if (!key) why = `${name(p)} is first in line, before ${names(rest)}`;
    else {
      const others = rest.map((i) => `${name(i)} ${rank(i)}`).join(', ');
      why = `${name(p)} has the smallest ${rankName}: ${rank(p)}, compared with ${others}${tie ? ' (on a tie the earlier arrival wins)' : ''}`;
    }
    chosen = p;
    snap(`The CPU is free. ${why}, so ${name(p)} runs next.`, 'pick');
    chosen = -1;
    if (previous >= 0 && previous !== p) {
      switches++;
      if (switchCost) {
        slices.push({ pid: p, from: time, to: time + switchCost, overhead: true });
        pass(switchCost);
        snap(
          `Switching from ${name(previous)} to ${name(p)} costs ${plural(switchCost, 'time unit')}: registers are saved and loaded, and nobody makes progress.`,
          'switch',
        );
      }
    }
    queue = rest;
    running = p;
    previous = p;
    used = 0;
    firstRun[p] ??= time;
    slices.push({ pid: p, from: time, to: time });
    admit(); // arrivals during the switch
    return p;
  };

  /** Runs `p` until something happens; true when a waiting process gained priority. */
  const run = (p: number): boolean => {
    const before = queue.map(priority);
    const untilBoost = age
      ? queue.filter((i) => priority(i) > 1).map((i) => age - (waited[i] % age))
      : [];
    const untilArrival = coming.length ? procs[coming[0]].arrival - time : Infinity;
    const dt = Math.min(left[p], quantum - used, untilArrival, ...untilBoost);
    const from = time;
    pass(dt);
    left[p] -= dt;
    used += dt;
    slices.push({ ...slices.pop()!, to: time });
    snap(
      `${name(p)} runs from ${from} to ${time} and ${left[p] ? `still needs ${left[p]}` : 'has nothing left to do'}.`,
      'run',
    );
    const gained = queue.filter((i, k) => priority(i) < before[k]);
    if (gained.length)
      snap(
        `Ageing: ${gained.map((i) => `${name(i)} has waited ${waited[i]}, so its priority improves to ${priority(i)}`).join('; ')}.`,
        'age',
      );
    return gained.length > 0;
  };

  const interrupt = (p: number, note: string) => {
    running = null;
    queue.push(p);
    snap(note, 'preempt');
  };

  t.snap(policy.goal, -1, { processes: n });
  admit();
  while (finish.includes(null)) {
    if (running === null && !queue.length) {
      const from = time;
      time = procs[coming[0]].arrival;
      snap(`Nobody is ready from ${from} to ${time}, so the CPU is idle.`, 'idle');
      admit();
    }
    const p: number = running ?? pick();
    const gained = run(p);
    if (!left[p]) {
      finish[p] = time;
      running = null;
      ended = p;
      const turn = turnaround(p);
      snap(
        `${name(p)} is finished. Turnaround = ${time} − ${procs[p].arrival} = ${turn}, waiting = ${turn} − ${procs[p].burst} = ${turn - procs[p].burst}.`,
        'done',
      );
      ended = -1;
      admit();
      continue;
    }
    const arrived = admit();
    if (used >= quantum) {
      if (queue.length)
        interrupt(
          p,
          `The time slice of ${quantum} is used up. ${name(p)} goes to the end of the queue with ${left[p]} left.`,
        );
      else {
        used = 0;
        snap(`The time slice is used up, but nobody else waits: ${name(p)} continues.`, 'preempt');
      }
    } else if (preemptive && (arrived || gained)) {
      const b = best();
      if (rank(b) < rank(p))
        interrupt(
          p,
          `${name(b)} has ${rankName} ${rank(b)}, less than the ${rank(p)} of ${name(p)}: ${name(p)} is interrupted and goes back to the queue.`,
        );
      else
        snap(
          `The best in the queue is ${name(b)} with ${rankName} ${rank(b)}. ${name(p)} has ${rank(p)}, so it keeps the CPU.`,
          'preempt',
        );
    }
  }

  over = true;
  const turn = procs.map((_, i) => turnaround(i));
  const waiting = turn.map((x, i) => x - procs[i].burst);
  const response = procs.map((p, i) => firstRun[i]! - p.arrival);
  const end = time;
  const frames = fitTime(
    t.finish(
      `All finished at time ${end}. Average waiting = (${waiting.join(' + ')}) / ${n} = ${average(waiting)}, turnaround ${average(turn)}, response ${average(response)}, with ${plural(switches, 'switch', 'switches')}. ${policy.lesson}`,
      line('end'),
      {
        'avg waiting': average(waiting),
        'avg turnaround': average(turn),
        'avg response': average(response),
        switches,
      },
    ),
    end,
  );
  return { frames, slices, waiting, turnaround: turn, response, switches };
}
