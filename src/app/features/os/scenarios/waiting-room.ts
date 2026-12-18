import { FieldValues, ScenarioField } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { Scene, SceneChip, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { average } from './scheduler';
import { Timeline, fitTime } from './timeline';

/** Somebody who comes at a time, wants in, and stays for a while. */
export interface Visitor {
  readonly name: string;
  readonly arrival: number;
  readonly stay: number;
  readonly writes?: boolean;
}

export interface Door {
  readonly goal: string;
  readonly place: string;
  /** Who of the waiting ones (in order of arrival) may go in now. */
  admit(queue: readonly number[], inside: readonly number[]): readonly number[];
  chips(queue: readonly number[], inside: readonly number[]): readonly SceneChip[];
  /** Explains an arrival; `entered` tells whether the door was open. */
  arrive(i: number, entered: boolean, inside: readonly number[], queue: readonly number[]): string;
  leave(i: number, next: readonly number[], queue: readonly number[]): string;
  /** Pseudocode lines for: entering, waiting, leaving. */
  line(i: number, what: 'enter' | 'wait' | 'leave'): number;
  summary(waits: readonly number[]): string;
}

export const visitorFields = (arrivals: string, stays: string): ScenarioField[] => [
  { id: 'arrivals', label: 'Arrival times', kind: 'text', default: arrivals },
  { id: 'stays', label: 'Time inside', kind: 'text', default: stays },
];

export function parseVisitors(v: FieldValues, name: (i: number) => string): Visitor[] {
  const arrivals = parseInts(v['arrivals'], { what: 'arrival times', maxCount: 10, lo: 0, hi: 60 });
  const stays = parseInts(v['stays'], { what: 'times inside', maxCount: 10, lo: 1, hi: 20 });
  if (arrivals.length !== stays.length)
    throw new InputError(
      `Both lists need the same length: there are ${arrivals.length} arrival times but ${stays.length} times inside.`,
    );
  return arrivals.map((arrival, i) => ({ name: name(i), arrival, stay: stays[i] }));
}

export function randomVisitors(rand: () => number, n: number): FieldValues {
  const list = (lo: number, hi: number) => Array.from({ length: n }, () => randomInt(rand, lo, hi));
  const arrivals = list(0, 9).sort((a, b) => a - b);
  return { arrivals: arrivals.join(', '), stays: list(1, 6).join(', ') };
}

/**
 * Runs visitors through a door that decides who may enter. At the same moment leaving comes before
 * arriving.
 */
export function waitingRoom(visitors: readonly Visitor[], door: Door): Frame<Scene>[] {
  const line = new Timeline(visitors.map((x) => x.name));
  const enteredAt: (number | null)[] = visitors.map(() => null);
  const done = visitors.map(() => false);
  let coming = visitors
    .map((_, i) => i)
    .sort((a, b) => visitors[a].arrival - visitors[b].arrival || a - b);
  let queue: number[] = [];
  let inside: number[] = [];
  let time = 0;
  let drawn = 0;
  let fresh: readonly number[] = [];
  const leaves = (i: number) => enteredAt[i]! + visitors[i].stay;

  /** Extends the bars up to the current time. */
  const draw = () => {
    for (const i of queue) line.add(i, Math.max(drawn, visitors[i].arrival), time, 'default');
    for (const i of inside) line.add(i, Math.max(drawn, enteredAt[i]!), time);
    drawn = time;
  };
  const cells = (list: readonly number[], caption: (i: number) => string, isInside: boolean) =>
    list.map((i) => ({
      id: i,
      value: visitors[i].name,
      caption: caption(i),
      state: fresh.includes(i)
        ? ('new' as const)
        : isInside
          ? ('active' as const)
          : ('default' as const),
    }));
  const t = new SceneTracer(() => ({
    chips: [{ label: 'time', value: time }, ...door.chips(queue, inside)],
    panels: [
      line.panel(
        time,
        (i) => inside.includes(i),
        (i) => done[i],
      ),
      {
        kind: 'cells',
        label: door.place,
        size: 60,
        cells: cells(inside, (i) => `till ${leaves(i)}`, true),
      },
      {
        kind: 'cells',
        label: 'waiting queue',
        size: 60,
        cells: cells(queue, (i) => `since ${visitors[i].arrival}`, false),
      },
    ],
  }));
  const names = (list: readonly number[]) => list.map((i) => visitors[i].name).join(', ');
  const vars = () => ({ time, inside: names(inside) || '–', waiting: names(queue) || '–' });
  const letIn = (): readonly number[] => {
    const next = door.admit(queue, inside);
    queue = queue.filter((i) => !next.includes(i));
    inside = [...inside, ...next];
    for (const i of next) enteredAt[i] = time;
    return next;
  };

  t.snap(door.goal, -1, vars());
  while (done.includes(false)) {
    time = Math.min(
      coming.length ? visitors[coming[0]].arrival : Infinity,
      ...inside.map((i) => leaves(i)),
    );
    draw();
    for (const i of inside.filter((x) => leaves(x) === time)) {
      inside = inside.filter((x) => x !== i);
      done[i] = true;
      fresh = letIn();
      t.snap(`Time ${time}: ${door.leave(i, fresh, queue)}`, door.line(i, 'leave'), vars());
    }
    for (const i of coming.filter((x) => visitors[x].arrival === time)) {
      const before = [...inside];
      const ahead = [...queue];
      queue = [...queue, i];
      fresh = letIn();
      const entered = fresh.includes(i);
      t.snap(
        `Time ${time}: ${door.arrive(i, entered, before, ahead)}`,
        door.line(i, entered ? 'enter' : 'wait'),
        vars(),
      );
      coming = coming.filter((x) => x !== i);
    }
    fresh = [];
  }
  const waits = visitors.map((x, i) => enteredAt[i]! - x.arrival);
  const end = time;
  return fitTime(
    t.finish(
      `Everybody is done at time ${end}. Average wait ${average(waits)}, longest wait ${plural(Math.max(...waits), 'unit')}. ${door.summary(waits)}`,
      -1,
      { end, waits: waits.join(', '), inside: line.list().join(' · ') },
    ),
    end,
  );
}
