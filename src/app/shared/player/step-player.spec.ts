import { Frame } from './frame';
import { StepPlayer } from './step-player';

const frames = (n: number): Frame<number>[] =>
  Array.from({ length: n }, (_, i) => ({ state: i, note: `step ${i}` }));

describe('StepPlayer', () => {
  afterEach(() => vi.useRealTimers());

  it('loads frames and navigates', () => {
    const p = new StepPlayer<number>();
    p.load(frames(5));
    expect(p.total()).toBe(5);
    expect(p.current()?.state).toBe(0);
    p.next();
    p.next();
    expect(p.index()).toBe(2);
    p.prev();
    expect(p.current()?.state).toBe(1);
    p.last();
    expect(p.atEnd()).toBe(true);
    p.first();
    expect(p.atStart()).toBe(true);
  });

  it('clamps seek', () => {
    const p = new StepPlayer<number>();
    p.load(frames(3));
    p.seek(99);
    expect(p.index()).toBe(2);
    p.seek(-4);
    expect(p.index()).toBe(0);
  });

  it('plays to the end and stops', () => {
    vi.useFakeTimers();
    const p = new StepPlayer<number>();
    p.load(frames(4), true);
    expect(p.playing()).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(p.index()).toBe(3);
    expect(p.playing()).toBe(false);
  });

  it('loadAtEnd jumps to final frame', () => {
    const p = new StepPlayer<number>();
    p.loadAtEnd(frames(6));
    expect(p.index()).toBe(5);
    expect(p.progress()).toBe(1);
  });

  it('stops forward steps at a gate until it opens', () => {
    vi.useFakeTimers();
    const p = new StepPlayer<number>();
    p.load(frames(6));
    let open = false;
    p.setGate((i) => i === 2 && !open);
    p.next();
    p.next();
    p.next();
    expect(p.index()).toBe(2);
    p.play();
    vi.advanceTimersByTime(10_000);
    expect(p.index()).toBe(2);
    expect(p.playing()).toBe(false);
    p.seek(4); // explicit jumps are not gated
    expect(p.index()).toBe(4);
    p.seek(2);
    open = true;
    p.next();
    expect(p.index()).toBe(3);
    p.setGate(null);
    p.next();
    expect(p.index()).toBe(4);
    vi.useRealTimers();
  });

  it('waits on a held step and continues once the hold ends', () => {
    vi.useFakeTimers();
    const p = new StepPlayer<number>();
    p.load(frames(4));
    p.play();
    p.setHold(true);
    vi.advanceTimersByTime(10_000);
    expect(p.index()).toBe(0);
    expect(p.playing()).toBe(true);
    p.setHold(false); // the due step is taken at once
    expect(p.index()).toBe(1);
    vi.advanceTimersByTime(10_000);
    expect(p.index()).toBe(3);
    expect(p.playing()).toBe(false);
    p.setHold(true);
    p.setHold(false); // nothing due while paused
    expect(p.index()).toBe(3);
    vi.useRealTimers();
  });
});
