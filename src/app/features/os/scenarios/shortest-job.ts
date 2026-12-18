import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { sjf, srtf } from './policies';
import {
  SCHEDULE_HELP,
  SCHEDULE_LEGEND,
  codeOf,
  parseProcesses,
  processFields,
  randomProcesses,
  schedule,
} from './scheduler';

const policy = (v: FieldValues) => (v['mode'] === 'srtf' ? srtf() : sjf());

export const SHORTEST_JOB: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'sjf-scheduling',
  legend: SCHEDULE_LEGEND,
  help: SCHEDULE_HELP,
  fields: [
    {
      id: 'mode',
      label: 'Version',
      kind: 'choice',
      default: 'sjf',
      options: [
        { id: 'sjf', label: 'Shortest job first' },
        { id: 'srtf', label: 'Shortest remaining time' },
      ],
    },
    ...processFields('0, 1, 2, 3', '7, 4, 1, 4'),
  ],
  examples: [
    { label: 'All arrive together', values: { arrivals: '0, 0, 0, 0', bursts: '6, 8, 7, 3' } },
    {
      label: 'Long job starves',
      values: { mode: 'srtf', arrivals: '0, 1, 3, 5, 7, 9', bursts: '6, 2, 2, 2, 2, 2' },
    },
  ],
  code: (v) => codeOf(policy(v)),
  random: (rand) => randomProcesses(rand),
  run: (v) => schedule(parseProcesses(v), policy(v)).frames,
};
