import { compareScenario } from '../../../layout/scenario-page/compare';
import { parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { SEARCH_ALGORITHMS, SEARCH_LABELS, SearchAlgorithmId } from '../models/searching';
import { SearchingEngine } from '../services/searching-engine';

const engine = new SearchingEngine();

export const SEARCH_RACE = compareScenario({
  topicId: 'search-race',
  goal: 'find the same number in the same sorted list with as few looks as possible.',
  options: SEARCH_ALGORITHMS.filter((id) => id !== 'bounds').map((id) => ({
    id,
    label: SEARCH_LABELS[id],
  })),
  initial: ['linear', 'binary'],
  legend: [
    { state: 'compare', label: 'Being looked at' },
    { state: 'muted', label: 'Ruled out' },
    { state: 'found', label: 'Found' },
  ],
  fields: [
    {
      id: 'values',
      label: 'Numbers (sorted for you)',
      kind: 'text',
      default: '3, 8, 12, 19, 25, 31, 42, 50, 57, 63, 70, 88',
    },
    { id: 'target', label: 'Look for', kind: 'number', default: '63', min: 0, max: 999 },
  ],
  examples: [
    { label: 'First element', values: { target: '3' } },
    {
      label: 'One huge outlier',
      values: {
        left: 'interpolation',
        values: '1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 999',
        target: '10',
      },
    },
  ],
  random: (rand) => {
    const set = new Set<number>();
    while (set.size < 14) set.add(randomInt(rand, 1, 99));
    const values = [...set].sort((a, b) => a - b);
    return { values: values.join(', '), target: String(values[randomInt(rand, 0, 13)]) };
  },
  run: (id, v) => {
    const values = [
      ...new Set(parseInts(v['values'], { minCount: 2, maxCount: 20, lo: 0, hi: 999 })),
    ].sort((a, b) => a - b);
    const target = parseOneInt(v['target'], 'the number to look for', 0, 999);
    const frames = engine.generate(id as SearchAlgorithmId, values, target);
    return {
      frames: frames.map((f) => ({
        ...f,
        state: {
          chips: [{ label: 'looks', value: f.state.probes }],
          panels: [
            {
              kind: 'cells' as const,
              label: 'list',
              cells: f.state.cells,
              pointers: f.state.pointers,
              size: 34,
            },
          ],
        },
      })),
      costs: [{ label: 'looks', value: frames[frames.length - 1].state.probes }],
    };
  },
});
