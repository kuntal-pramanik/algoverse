import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { fcfs } from './policies';
import {
  SCHEDULE_HELP,
  SCHEDULE_LEGEND,
  codeOf,
  parseProcesses,
  processFields,
  randomProcesses,
  schedule,
} from './scheduler';

export const FCFS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'fcfs-scheduling',
  legend: SCHEDULE_LEGEND,
  help: SCHEDULE_HELP,
  fields: processFields('0, 1, 2, 3', '5, 3, 1, 4'),
  examples: [
    {
      label: 'Convoy: long job first',
      values: { arrivals: '0, 1, 2, 3', bursts: '15, 1, 2, 1' },
    },
    {
      label: 'Same jobs, long one last',
      values: { arrivals: '3, 0, 1, 2', bursts: '15, 1, 2, 1' },
    },
    { label: 'CPU idles', values: { arrivals: '0, 6, 7', bursts: '3, 4, 2' } },
  ],
  code: () => codeOf(fcfs()),
  random: (rand) => randomProcesses(rand),
  run: (v) => schedule(parseProcesses(v), fcfs()).frames,
};
