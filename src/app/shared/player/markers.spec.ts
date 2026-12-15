import { CallTracker } from './calls';
import { Frame } from './frame';
import { nextRunOfLine, timelineMarkers } from './markers';

const frame = (line: number, state: unknown = {}): Frame<unknown> => ({ state, note: 'n', line });

describe('timeline markers', () => {
  it('marks swaps, first-time lines and the moment something is found', () => {
    const cell = (state: string) => ({ bars: [{ id: 1, state }] });
    const frames = [
      frame(0),
      frame(1),
      frame(1),
      frame(1, cell('swap')),
      frame(1, cell('found')),
      frame(1, cell('found')),
      frame(2),
    ];
    expect(timelineMarkers(frames)).toEqual([
      { index: 1, kind: 'key' },
      { index: 3, kind: 'swap' },
      { index: 4, kind: 'found' },
      { index: 6, kind: 'key' },
    ]);
  });

  it('reads states kept in plain records and new recursive calls', () => {
    const calls = new CallTracker();
    const frames: Frame<unknown>[] = [{ ...frame(0), calls: calls.snapshot() }];
    calls.enter('f(1)');
    frames.push({ ...frame(0), calls: calls.snapshot() });
    frames.push({ ...frame(0, { nodes: { A: 'swap' } }), calls: calls.snapshot() });
    expect(timelineMarkers(frames).map((m) => m.kind)).toEqual(['call', 'swap']);
  });

  it('thins crowded timelines but keeps the rare marks', () => {
    const frames = Array.from({ length: 1000 }, (_, i) =>
      frame(0, i === 503 ? { x: 'found' } : { x: 'swap' }),
    );
    const marks = timelineMarkers(frames, 20);
    expect(marks.length).toBeLessThanOrEqual(20);
    expect(marks).toContainEqual({ index: 503, kind: 'found' });
    expect(marks.map((m) => m.index)).toEqual([...marks.map((m) => m.index)].sort((a, b) => a - b));
  });

  it('finds the next run of a line and starts over at the end', () => {
    const frames = [0, 1, 2, 1].map((l) => frame(l));
    expect(nextRunOfLine(frames, 1, 0)).toBe(1);
    expect(nextRunOfLine(frames, 1, 1)).toBe(3);
    expect(nextRunOfLine(frames, 1, 3)).toBe(1);
    expect(nextRunOfLine(frames, 2, 2)).toBe(2);
    expect(nextRunOfLine(frames, 9, 0)).toBe(-1);
    expect(nextRunOfLine([], 0, 0)).toBe(-1);
  });
});
