import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { roundRobin } from './policies';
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
  roundRobin(
    parseOneInt(v['quantum'], 'the time slice', 1, 20),
    parseOneInt(v['cost'], 'the switch cost', 0, 3),
  );

export const ROUND_ROBIN: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'round-robin',
  legend: [...SCHEDULE_LEGEND, { state: 'removed', label: 'Lost to switching' }],
  help: SCHEDULE_HELP,
  fields: [
    ...processFields('0, 1, 2, 3', '5, 3, 1, 4'),
    { id: 'quantum', label: 'Time slice', kind: 'number', default: '2', min: 1, max: 20 },
    { id: 'cost', label: 'Cost of a switch', kind: 'number', default: '0', min: 0, max: 3 },
  ],
  examples: [
    { label: 'Tiny slice, costly switches', values: { quantum: '1', cost: '1' } },
    { label: 'Longer slice, same cost', values: { quantum: '4', cost: '1' } },
    { label: 'Huge slice = first come, first served', values: { quantum: '20' } },
  ],
  code: (v) => codeOf(policy(v)),
  random: (rand) => randomProcesses(rand),
  run: (v) => schedule(parseProcesses(v), policy(v)).frames,
};
