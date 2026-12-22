import { casesScenario } from '../../../layout/scenario-page/cases';
import { parseInts } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { Scene } from '../../../ui/scene-view/scene';
import { SORT_ALGORITHMS, SortAlgorithmId, SortState } from '../models/sorting';
import { SortingEngine } from '../services/sorting-engine';

const engine = new SortingEngine();
export const MAX_CASE_VALUES = 20;

const values = (text: string | undefined) =>
  parseInts(text, { what: 'values', minCount: 3, maxCount: MAX_CASE_VALUES, lo: 1, hi: 99 });

/** The same values in the order of an input case. */
export function arrange(caseId: string, list: readonly number[]): number[] {
  const up = [...list].sort((a, b) => a - b);
  if (caseId === 'sorted') return up;
  if (caseId === 'reversed') return up.reverse();
  return [...list];
}

const scene = (s: SortState): Scene => ({
  chips: [
    { label: 'comparisons', value: s.comparisons },
    { label: 'writes', value: s.writes },
  ],
  panels: [
    { kind: 'bars', label: 'values', bars: s.bars, max: 99, height: 130 },
    ...(s.aux?.length
      ? [{ kind: 'bars' as const, label: s.auxLabel ?? 'buffer', bars: s.aux, max: 99, height: 70 }]
      : []),
  ],
});

/** One sorting algorithm on sorted, typed and reversed input, side by side. */
export const SORTING_CASES = casesScenario({
  topicId: 'sorting-cases',
  goal: 'see how much the order of the input matters, with nothing else changed.',
  options: SORT_ALGORITHMS.map((id) => ({ id, label: engine.info(id).name })),
  initial: 'insertion',
  cases: [
    { id: 'sorted', label: 'Already sorted' },
    { id: 'typed', label: 'As typed' },
    { id: 'reversed', label: 'Reversed' },
  ],
  fields: [
    {
      id: 'values',
      label: 'Values (1–99)',
      kind: 'text',
      default: '38 12 77 5 64 21 90 46 3 55',
      placeholder: 'e.g. 38 12 77 5 64',
    },
  ],
  examples: [
    { label: 'Quick Sort', values: { algo: 'quick' } },
    { label: 'Bubble Sort', values: { algo: 'bubble' } },
    { label: 'Merge Sort (order barely matters)', values: { algo: 'merge' } },
  ],
  legend: [
    { state: 'compare', label: 'Comparing' },
    { state: 'swap', label: 'Swap / write' },
    { state: 'pivot', label: 'Pivot / minimum' },
    { state: 'sorted', label: 'Sorted' },
  ],
  help: 'Operations = comparisons + writes. The lane with the least is the best case for this algorithm, the one with the most its worst case.',
  random: (rand, v) => ({
    ...v,
    values: Array.from({ length: randomInt(rand, 6, 14) }, () => randomInt(rand, 1, 99)).join(' '),
  }),
  run: (id, caseId, v) => {
    const frames = engine.generate(id as SortAlgorithmId, arrange(caseId, values(v['values'])));
    const end = frames.at(-1)!.state;
    return {
      frames: frames.map((f) => ({ ...f, state: scene(f.state) })),
      costs: [
        { label: 'operations', value: end.comparisons + end.writes },
        { label: 'comparisons', value: end.comparisons },
        { label: 'writes', value: end.writes },
      ],
    };
  },
});
