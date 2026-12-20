import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import {
  PAGE_POLICIES,
  PagePolicy,
  pagingCode,
  pagingFrames,
  parseRefs,
  randomRefs,
  refsField,
} from './paging';

const policyOf = (v: FieldValues) => v['policy'] as PagePolicy;

export const PAGE_REPLACEMENT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'page-replacement',
  legend: [
    { state: 'found', label: 'Hit' },
    { state: 'new', label: 'Loaded' },
    { state: 'removed', label: 'Thrown out / fault' },
    { state: 'compare', label: 'Second chance' },
  ],
  help: 'The table is the one from textbooks: one column per request, one row per frame. Under the memory cells you see what the strategy looks at.',
  fields: [
    {
      id: 'policy',
      label: 'Strategy',
      kind: 'choice',
      default: 'lru',
      options: PAGE_POLICIES,
    },
    refsField('7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2'),
    { id: 'size', label: 'Frames of memory', kind: 'number', default: '3', min: 1, max: 6 },
  ],
  examples: [
    {
      label: 'A loop that just does not fit',
      values: { refs: '1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4' },
    },
    { label: 'One favourite page', values: { refs: '1, 2, 1, 3, 1, 4, 1, 5, 1, 6, 1', size: '2' } },
  ],
  code: (v) => pagingCode(policyOf(v)),
  random: (rand) => ({ refs: randomRefs(rand) }),
  run: (v) =>
    pagingFrames(
      parseRefs(v['refs']),
      parseOneInt(v['size'], 'the number of frames', 1, 6),
      policyOf(v),
    ),
};
