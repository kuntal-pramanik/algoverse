import { cellsPanel } from '../../ui/scene-view/scene';
import { compareScenario } from './compare';
import { defaultsOf } from './scenario';

const spec = compareScenario({
  topicId: 'x',
  goal: 'count.',
  options: [
    { id: 'fast', label: 'Fast' },
    { id: 'slow', label: 'Slow' },
  ],
  initial: ['slow', 'fast'],
  fields: [{ id: 'n', label: 'n', kind: 'number', default: '6' }],
  legend: [],
  random: () => ({}),
  run: (id, v) => {
    const steps = id === 'fast' ? 2 : Number(v['n']);
    return {
      frames: Array.from({ length: steps + 1 }, (_, i) => ({
        state: { panels: [cellsPanel('c', [i])] },
        note: `${id} ${i}`,
      })),
      costs: [{ label: 'steps', value: steps }],
    };
  },
});

describe('compareScenario', () => {
  it('plays both lanes in step and keeps a finished lane on its result', () => {
    const frames = spec.run(defaultsOf(spec));
    expect(frames.length).toBe(7);
    const lanes = (t: number) => frames[t].state.lanes!.map((l) => [l.note, l.done]);
    expect(lanes(1)).toEqual([
      ['slow 1', false],
      ['fast 1', false],
    ]);
    expect(frames[2].note).toContain('Fast is finished after 2 steps');
    expect(lanes(5)).toEqual([
      ['slow 5', false],
      ['fast 2', true],
    ]);
    const last = frames.at(-1)!;
    expect(last.note).toContain('Fast does better here: steps 2 instead of 6 (3.0× less)');
    expect(last.state.lanes!.map((l) => l.best)).toEqual([false, true]);
  });

  it('calls equal results a draw', () => {
    const frames = spec.run({ left: 'fast', right: 'fast', n: '6' });
    expect(frames.at(-1)!.note).toMatch(/^A draw/);
    expect(frames.at(-1)!.state.lanes!.some((l) => l.best)).toBe(false);
  });
});
