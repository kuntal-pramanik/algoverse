import { LessonDto } from '../../models/lesson';

/** Lessons for: operating systems. */
export const LESSONS_I: Readonly<Record<string, LessonDto>> = {
  'fcfs-scheduling': {
    topicId: 'fcfs-scheduling',
    concept:
      'A CPU core can run only one process at a time, so the others wait in a ready queue. First come, first served is the simplest rule: processes run in the order in which they arrive, each one until it is finished.',
    analogy:
      'One checkout in a supermarket: if the person in front has a full trolley, everybody with a single item waits behind them.',
    steps: [
      'A process that arrives goes to the end of the queue.',
      'When the CPU is free, the first one in the queue gets it.',
      'It runs until it is finished; nobody can interrupt it.',
      'Turnaround time = finish − arrival; waiting time = turnaround − run time.',
    ],
    example:
      'Run times 15, 1, 2, 1 arriving at 0, 1, 2, 3: the three short jobs wait 14, 14 and 15 for the long one.',
    whenToUse: [
      'Batch jobs where the order must be fair and simple',
      'As the baseline for other schedulers',
    ],
    pitfalls: [
      'Convoy effect: one long job delays all short ones',
      'Bad for interactive programs, because nobody is interrupted',
    ],
  },
  'sjf-scheduling': {
    topicId: 'sjf-scheduling',
    concept:
      'Shortest job first takes the waiting process with the smallest run time. The version that may interrupt, shortest remaining time first, also takes the CPU away when a newcomer has less work left than the running process.',
    analogy:
      'At a copier you let the person with one page go before you print your 200-page report.',
    steps: [
      'Look at everybody in the ready queue.',
      'Choose the one with the smallest run time (or the least time left).',
      'Shortest job first: run it until it is finished.',
      'Shortest remaining time: after every arrival, check whether the newcomer needs less.',
    ],
    example:
      'Run times 6, 8, 7, 3 arriving together: order 3, 6, 7, 8 gives an average wait of 7; the order of arrival gives 10.25.',
    whenToUse: [
      'Batch systems where run times are known',
      'As the lower limit: no scheduler has a smaller average wait than shortest remaining time',
    ],
    pitfalls: [
      'Real run times are unknown and must be estimated from the past',
      'Long jobs can starve while short ones keep arriving',
    ],
  },
  'round-robin': {
    topicId: 'round-robin',
    concept:
      'Round robin gives every process a short time slice (the quantum). When it is used up, the process goes to the end of the queue and the next one runs. Everybody starts soon, which makes a computer feel responsive.',
    analogy: 'Children sharing one swing: everybody gets two minutes, then joins the line again.',
    steps: [
      'The first process in the queue gets the CPU for at most one time slice.',
      'If it finishes earlier, the next one starts at once.',
      'If not, it is interrupted and goes to the end of the queue.',
      'Each change of process is a context switch, which costs some time.',
    ],
    example:
      'Run times 4 and 2, slice 2: P1, P2, P1. With a cost of 1 per switch the work of 6 takes 8 time units.',
    whenToUse: ['Interactive systems with many users or programs', 'Sharing servers fairly'],
    pitfalls: [
      'A slice that is too short wastes the CPU on switching',
      'A slice that is too long behaves like first come, first served',
      'Equal jobs all finish late: the average wait is often higher than without turns',
    ],
  },
  'priority-scheduling': {
    topicId: 'priority-scheduling',
    concept:
      'Every process has a priority, and the most important one runs. Here 1 is the most important. Ageing improves the priority of those who wait, so that even unimportant work is done some day.',
    analogy:
      'An emergency room treats the most urgent patient first, but moves others up when they have waited for long.',
    steps: [
      'Choose the waiting process with the smallest priority number.',
      'If interrupting is allowed, a more important arrival takes over the CPU.',
      'With ageing, the number of a waiting process drops by one at regular intervals.',
      'A process keeps the improvement it gained while waiting.',
    ],
    example:
      'P2 has priority 4 and better work keeps arriving. Without ageing it waits 18 units, with ageing every 3 units only 10.',
    whenToUse: [
      'Systems with urgent and less urgent work',
      'Real-time tasks next to background jobs',
    ],
    pitfalls: [
      'Starvation without ageing',
      'In some systems a larger number means more important – always check',
      'Priority inversion: an unimportant process holds a lock that an important one needs',
    ],
  },
  'scheduling-race': {
    topicId: 'scheduling-race',
    concept:
      'Two schedulers get exactly the same processes. You see both timelines grow and compare average waiting time, response time, longest wait and number of switches.',
    analogy: 'Two checkouts serve the same queue of customers, each with its own rules.',
    steps: [
      'Choose a scheduler for each lane.',
      'Choose what counts: waiting time or response time.',
      'Enter your own processes or take an example.',
      'Compare the two timelines and the averages at the end.',
    ],
    example:
      'Three jobs of length 4, slice 2: first come, first served waits less on average, round robin responds sooner.',
    whenToUse: [
      'Seeing that no scheduler is the best for every goal',
      'Checking exercises from a course',
    ],
    pitfalls: [
      'Deciding by one number only: a good average can hide a process that waits very long',
      'The race ignores the time that switches cost; the Round Robin page can add it',
    ],
  },
};
