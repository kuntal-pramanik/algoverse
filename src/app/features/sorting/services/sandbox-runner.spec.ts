import { TestBed } from '@angular/core/testing';
import { SandboxRunner } from './sandbox-runner';

describe('SandboxRunner', () => {
  const g = globalThis as unknown as { Worker?: unknown };
  const original = g.Worker;
  afterEach(() => (g.Worker = original));

  it('explains instead of running when Web Workers are unavailable', async () => {
    g.Worker = undefined;
    const runner = TestBed.inject(SandboxRunner);
    expect(runner.supported).toBe(false);
    const result = await runner.run('swap(0, 1);', [2, 1]);
    expect(result.error).toContain('Web Worker');
    expect(result.ops).toEqual([]);
    expect(result.final).toEqual([2, 1]);
  });
});
