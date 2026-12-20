import { TestBed } from '@angular/core/testing';
import { LabInput } from '../../shared/sandbox/lab-exec';
import { CodeRunner } from './code-runner';

describe('CodeRunner', () => {
  const g = globalThis as unknown as { Worker?: unknown };
  const original = g.Worker;
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;
  const input: LabInput = { tool: 'search', params: ['n'], values: { n: 1 }, list: [1] };
  afterEach(() => {
    g.Worker = original;
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
  });

  it('explains when Web Workers are unavailable', async () => {
    g.Worker = undefined;
    const r = await TestBed.inject(CodeRunner).run('return 1', input);
    expect(r.error).toContain('Web Worker');
  });

  it('posts the code, passes the result on and stops the worker', async () => {
    let stopped = 0;
    g.Worker = class {
      onmessage?: (e: unknown) => void;
      postMessage(data: { code: string }) {
        queueMicrotask(() =>
          this.onmessage!({
            data: { ops: [], returned: data.code, error: null, truncated: false },
          }),
        );
      }
      terminate() {
        stopped++;
      }
    };
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    const r = await TestBed.inject(CodeRunner).run('abc', input);
    expect([r.returned, stopped]).toEqual(['abc', 1]);
  });
});
