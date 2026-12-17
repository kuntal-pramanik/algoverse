import { TestBed } from '@angular/core/testing';
import { executeSandbox } from '../services/sandbox-exec';
import { SandboxRunner } from '../services/sandbox-runner';
import { MAX_SANDBOX_SIZE, SandboxStore } from './sandbox-store';

/** Runs the code in-process instead of a worker (jsdom has no Web Worker). */
const inlineRunner = {
  supported: true,
  run: (code: string, values: readonly number[]) =>
    Promise.resolve(executeSandbox(code, values, 3000)),
};

describe('SandboxStore', () => {
  let store: SandboxStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SandboxStore, { provide: SandboxRunner, useValue: inlineRunner }],
    });
    store = TestBed.inject(SandboxStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with an example and only the input frame', () => {
    expect(store.code()).toContain('compare(j, j + 1)');
    expect(store.player.total()).toBe(1);
    expect(store.view().bars.length).toBe(10);
  });

  it('runs the code and animates its operations', async () => {
    const result = await store.run();
    expect(result.error).toBeNull();
    expect(store.running()).toBe(false);
    expect(store.player.total()).toBe(result.ops.length + 2);
    store.player.last();
    const values = store.view().bars.map((b) => b.value);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });

  it('reports errors from the code', async () => {
    store.setCode('swap(0, n);');
    const result = await store.run();
    expect(store.result()?.error).toBe(result.error);
    expect(result.error).toMatch(/RangeError/);
  });

  it('clamps input and reruns on new data', async () => {
    store.setSize(500);
    expect(store.size()).toBe(MAX_SANDBOX_SIZE);
    store.setCustom([3, 1, 2]);
    expect(store.input()).toEqual([3, 1, 2]);
    await store.run();
    store.player.last();
    expect(store.view().bars.map((b) => b.value)).toEqual([1, 2, 3]);
  });

  it('keeps only the newest run when runs overlap', async () => {
    store.setCode('compare(0, 1);');
    const first = store.run();
    store.setCode('swap(0, 1);');
    await Promise.all([first, store.run()]);
    expect(store.result()?.ops[0]?.op).toBe('swap');
  });
});
