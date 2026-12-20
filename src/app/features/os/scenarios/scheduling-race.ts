import { compareScenario } from '../../../layout/scenario-page/compare';
import { FieldValues } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { byPriority, fcfs, roundRobin, sjf, srtf } from './policies';
import {
  Policy,
  SCHEDULE_HELP,
  SCHEDULE_LEGEND,
  average,
  parseProcesses,
  processFields,
  randomProcesses,
  schedule,
} from './scheduler';

const AGE = 4;

const SCHEDULERS: readonly {
  readonly id: string;
  readonly label: string;
  readonly policy: (v: FieldValues) => Policy;
}[] = [
  { id: 'fcfs', label: 'First come, first served', policy: fcfs },
  { id: 'sjf', label: 'Shortest job first', policy: sjf },
  { id: 'srtf', label: 'Shortest remaining time', policy: srtf },
  {
    id: 'rr',
    label: 'Round robin',
    policy: (v) => roundRobin(parseOneInt(v['quantum'], 'the time slice', 1, 20)),
  },
  { id: 'priority', label: 'Priority', policy: () => byPriority(true, 0) },
  { id: 'ageing', label: 'Priority with ageing', policy: () => byPriority(true, AGE) },
];

export const SCHEDULING_RACE = compareScenario({
  topicId: 'scheduling-race',
  goal: 'run the same processes on one CPU; the lower average wins.',
  options: SCHEDULERS.map(({ id, label }) => ({ id, label })),
  initial: ['fcfs', 'rr'],
  legend: SCHEDULE_LEGEND,
  help: `${SCHEDULE_HELP} Only round robin uses the time slice, and only the two priority schedulers use the priorities. Ageing improves a priority after every ${AGE} units of waiting.`,
  fields: [
    {
      id: 'by',
      label: 'Compare by',
      kind: 'choice',
      default: 'waiting',
      options: [
        { id: 'waiting', label: 'Waiting time' },
        { id: 'response', label: 'Response time' },
      ],
    },
    ...processFields('0, 1, 2, 3', '8, 2, 4, 1', '3, 2, 4, 1'),
    { id: 'quantum', label: 'Time slice', kind: 'number', default: '2', min: 1, max: 20 },
  ],
  examples: [
    { label: 'Best average waiting', values: { left: 'sjf', right: 'srtf' } },
    {
      label: 'Equal jobs: turns only delay',
      values: { arrivals: '0, 0, 0, 0', bursts: '5, 5, 5, 5' },
    },
    {
      label: 'Starvation and ageing',
      values: {
        left: 'priority',
        right: 'ageing',
        arrivals: '0, 1, 2, 5, 9, 13',
        bursts: '3, 4, 4, 4, 4, 4',
        priorities: '2, 4, 1, 2, 2, 2',
      },
    },
  ],
  random: (rand) => randomProcesses(rand, true),
  run: (id, v) => {
    const { policy } = SCHEDULERS.find((s) => s.id === id)!;
    const r = schedule(parseProcesses(v), policy(v));
    const waiting = { label: 'avg waiting', value: average(r.waiting) };
    const response = { label: 'avg response', value: average(r.response) };
    return {
      // the table would be too wide for a lane
      frames: r.frames.map((f) => ({
        ...f,
        state: { ...f.state, panels: f.state.panels.filter((p) => p.kind !== 'matrix') },
      })),
      costs: [
        ...(v['by'] === 'response' ? [response, waiting] : [waiting, response]),
        { label: 'longest wait', value: Math.max(...r.waiting) },
        { label: 'switches', value: r.switches },
      ],
    };
  },
});
