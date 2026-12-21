import { cellsPanel } from '../../ui/scene-view/scene';
import { casesScenario } from './cases';
import { defaultsOf } from './scenario';

const spec = casesScenario({
  topicId: 'x',
  goal: 'count.',
  options: [
    { id: 'steady', label: 'Steady' },
    { id: 'picky', label: 'Picky' },
  ],
  initial: 'picky',
  cases: [
    { id: 'easy', label: 'Easy' },
    { id: 'mid', label: 'Middle' },
    { id: 'hard', label: 'Hard' },
  ],
  fields: [],
  legend: [],
  random: () => ({}),
  run: (id, c) => {
    const steps = id === 'steady' ? 3 : { easy: 1, mid: 3, hard: 6 }[c]!;
    return {
      frames: Array.from({ length: steps + 1 }, (_, i) => ({
        state: { panels: [cellsPanel('c', [i])] },
        note: `${c} ${i}`,
      })),
      costs: [{ label: 'steps', value: steps }],
    };
  },
});

describe('casesScenario', () => {
  it('plays every case in step and names the best and the worst one', () => {
    const frames = spec.run(defaultsOf(spec));
    expect(frames.length).toBe(7);
    expect(frames[0].note).toContain('easy, middle, hard');
    expect(frames[1].note).toContain('Easy is finished after 1 steps');
    expect(frames[4].state.lanes!.map((l) => [l.note, l.done])).toEqual([
      ['easy 1', true],
      ['mid 3', true],
      ['hard 4', false],
    ]);
    const last = frames.at(-1)!;
    expect(last.state.lanes!.map((l) => [l.best, l.worst])).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
    expect(last.note).toContain('Easy is the best case here, Hard the worst – 6.0× as much');
  });

  it('says so when the order does not matter', () => {
    const last = spec.run({ algo: 'steady' }).at(-1)!;
    expect(last.note).toContain('the same work (steps 3) on every order');
    expect(last.state.lanes!.some((l) => l.best || l.worst)).toBe(false);
  });
});
