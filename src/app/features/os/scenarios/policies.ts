import { Policy } from './scheduler';

/** The schedulers of this category; each topic page and the race pick from here. */

export const fcfs = (): Policy => ({
  goal: 'Goal: share one CPU between several processes, fairly and simply. First come, first served lets them run in the order in which they arrive, each one until it is finished.',
  program: [
    ['loop', 'while processes are unfinished'],
    ['admit', '  append new arrivals to the queue'],
    ['idle', '  if queue is empty: wait for the next arrival'],
    ['pick', '  p ← queue.removeFirst()'],
    ['run', '  run p until it is finished'],
    ['done', '  waiting[p] ← finish − arrival − run time'],
    ['end', 'return average of waiting'],
  ],
  lesson:
    'One long process at the front makes everybody behind it wait: that is the convoy effect.',
});

export const sjf = (): Policy => ({
  goal: 'Goal: keep the average waiting time low. Shortest job first takes the waiting process with the smallest run time, because a short job delays the others only a little.',
  key: 'left',
  program: [
    ['loop', 'while processes are unfinished'],
    ['admit', '  add new arrivals to the queue'],
    ['idle', '  if queue is empty: wait for the next arrival'],
    ['pick', '  p ← process in queue with the smallest run time'],
    ['run', '  run p until it is finished'],
    ['done', '  waiting[p] ← finish − arrival − run time'],
    ['end', 'return average of waiting'],
  ],
  lesson:
    'When all processes arrive together, no other order gives a smaller average. The catch: run times must be known or guessed, and long jobs can starve.',
});

export const srtf = (): Policy => ({
  goal: 'Goal: keep the average waiting time as low as possible. Shortest remaining time first always runs the process with the least work left, and a new arrival with less work takes over the CPU at once.',
  key: 'left',
  preemptive: true,
  program: [
    ['loop', 'while processes are unfinished'],
    ['admit', '  add new arrivals to the queue'],
    ['idle', '  if queue is empty: wait for the next arrival'],
    ['pick', '  p ← process in queue with the least time left'],
    ['run', '  run p until it is finished or someone arrives'],
    ['preempt', '  if someone has less time left than p: put p back'],
    ['done', '  if p is finished: waiting[p] ← finish − arrival − run time'],
    ['end', 'return average of waiting'],
  ],
  lesson:
    'No other scheduler gets a smaller average waiting time. The price: more switches, run times must be guessed, and long jobs can starve.',
});

export const roundRobin = (quantum: number, switchCost = 0): Policy => ({
  goal: `Goal: let everybody start soon. Round robin gives each process at most ${quantum} time ${quantum === 1 ? 'unit' : 'units'}, then it goes to the end of the queue and the next one gets its turn.`,
  quantum,
  switchCost,
  program: [
    ['loop', 'while processes are unfinished'],
    ['admit', '  append new arrivals to the queue'],
    ['idle', '  if queue is empty: wait for the next arrival'],
    ['pick', '  p ← queue.removeFirst()'],
    ['switch', '  save the old process, load p'],
    ['run', `  run p for at most ${quantum}`],
    ['done', '  if p is finished: waiting[p] ← finish − arrival − run time'],
    ['preempt', '  else: append p to the end of the queue'],
    ['end', 'return averages'],
  ],
  lesson:
    'A short time slice gives quick responses but many switches; a very long one turns round robin into first come, first served.',
});

export const byPriority = (preemptive: boolean, age: number): Policy => ({
  goal: `Goal: run the important work first. The process with the smallest priority number gets the CPU. ${age ? `So that nobody waits forever, every ${age} units of waiting improve the priority by one (ageing).` : 'Without ageing, an unimportant process may wait for a very long time.'}`,
  key: 'priority',
  preemptive,
  age,
  program: [
    ['loop', 'while processes are unfinished'],
    ['admit', '  add new arrivals to the queue'],
    ['idle', '  if queue is empty: wait for the next arrival'],
    ['pick', '  p ← process in queue with the smallest priority number'],
    ['run', preemptive ? '  run p until something changes' : '  run p until it is finished'],
    ...(age ? [['age', `  waited another ${age}: priority ← max(1, priority − 1)`] as const] : []),
    ...(preemptive
      ? [['preempt', '  if someone is more important than p: put p back'] as const]
      : []),
    ['done', '  if p is finished: waiting[p] ← finish − arrival − run time'],
    ['end', 'return averages'],
  ],
  lesson: age
    ? 'Ageing gives every process the best priority sooner or later, so nobody starves.'
    : 'Without ageing, a steady stream of important work can keep an unimportant process waiting forever: it starves.',
});
