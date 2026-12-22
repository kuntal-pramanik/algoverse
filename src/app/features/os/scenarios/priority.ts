import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { byPriority } from './policies';
import {
  SCHEDULE_HELP,
  SCHEDULE_LEGEND,
  codeOf,
  parseProcesses,
  processFields,
  randomProcesses,
  schedule,
} from './scheduler';

const policy = (v: FieldValues) =>
  byPriority(v['mode'] === 'preemptive', parseOneInt(v['age'], 'ageing', 0, 20));

export const PRIORITY: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'priority-scheduling',
  legend: [...SCHEDULE_LEGEND, { state: 'new', label: 'Priority improved by ageing' }],
  help: SCHEDULE_HELP,
  fields: [
    {
      id: 'mode',
      label: 'Version',
      kind: 'choice',
      default: 'preemptive',
      options: [
        { id: 'preemptive', label: 'May interrupt' },
        { id: 'waits', label: 'Never interrupts' },
      ],
    },
    ...processFields('0, 1, 2, 5, 9, 13', '3, 4, 4, 4, 4, 4', '2, 4, 1, 2, 2, 2'),
    {
      id: 'age',
      label: 'Ageing after (0 = off)',
      kind: 'number',
      default: '3',
      min: 0,
      max: 20,
    },
  ],
  examples: [
    { label: 'Without ageing: P2 starves', values: { age: '0' } },
    {
      label: 'All arrive together',
      values: { arrivals: '0, 0, 0, 0', bursts: '4, 2, 5, 3', priorities: '3, 1, 4, 2', age: '0' },
    },
  ],
  code: (v) => codeOf(policy(v)),
  random: (rand) => randomProcesses(rand, true),
  run: (v) => schedule(parseProcesses(v), policy(v)).frames,
};
