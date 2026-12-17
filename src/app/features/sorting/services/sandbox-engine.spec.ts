import { TestBed } from '@angular/core/testing';
import { SANDBOX_EXAMPLES, executeSandbox } from './sandbox-exec';
import { SandboxEngine } from './sandbox-engine';

describe('SandboxEngine', () => {
  let engine: SandboxEngine;
  const values = [42, 7, 19, 3, 25];

  beforeEach(() => (engine = TestBed.inject(SandboxEngine)));

  it('animates a working sort and ends sorted', () => {
    const result = executeSandbox(SANDBOX_EXAMPLES[0].code, values, 3000);
    const frames = engine.frames(values, result);
    expect(frames.length).toBe(result.ops.length + 2);
    const last = frames.at(-1)!;
    expect(last.state.bars.map((b) => b.value)).toEqual([3, 7, 19, 25, 42]);
    expect(last.state.bars.every((b) => b.state === 'sorted')).toBe(true);
    expect(last.note).toContain('Sorted!');
    expect(frames[1].note).toMatch(/^compare\(0, 1\)/);
    for (const f of frames) expect(f.note.length).toBeGreaterThan(10);
  });

  it('points at the first pair that is still out of order', () => {
    const buggy = SANDBOX_EXAMPLES.find((e) => e.id === 'buggy')!;
    const frames = engine.frames(values, executeSandbox(buggy.code, values, 3000));
    const last = frames.at(-1)!;
    expect(last.note).toContain('Not sorted yet');
    expect(last.state.bars.filter((b) => b.state === 'removed').length).toBe(2);
  });

  it('explains errors, time-outs and the operation limit', () => {
    const err = engine.frames(values, executeSandbox('swap(0, 99);', values, 10));
    expect(err.at(-1)!.note).toContain('RangeError');
    const slow = engine.frames(values, {
      ops: [],
      final: values,
      error: 'Your code ran for more than 2 seconds and was stopped.',
      truncated: false,
      timedOut: true,
    });
    expect(slow.at(-1)!.note).toMatch(/^Your code ran for more than 2 seconds/);
    const long = engine.frames(values, executeSandbox('while (true) compare(0, 1);', values, 50));
    expect(long.at(-1)!.note).toContain('Stopped after');
  });

  it('shows the input before anything ran', () => {
    expect(engine.idle(values).state.bars.map((b) => b.value)).toEqual(values);
  });
});
