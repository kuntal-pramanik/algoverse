import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { SANDBOX_OP_LIMIT, SandboxResult, executeSandbox } from './sandbox-exec';

/** How long the learner's code may run before the worker is stopped. */
export const SANDBOX_TIMEOUT_MS = 2000;

/**
 * Runs learner code in a throw-away Web Worker: it has no access to the page, the DOM or the
 * app's state, and is terminated after each run (or after `SANDBOX_TIMEOUT_MS`, which also
 * stops infinite loops).
 */
@Injectable({ providedIn: 'root' })
export class SandboxRunner {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  get supported(): boolean {
    return this.browser && typeof Worker !== 'undefined' && typeof Blob !== 'undefined';
  }

  run(code: string, values: readonly number[]): Promise<SandboxResult> {
    if (!this.supported) {
      return Promise.resolve(
        fail(values, 'Running your code needs a browser with Web Worker support.'),
      );
    }
    const source = `const run = ${executeSandbox.toString()};
self.onmessage = (e) => { self.postMessage(run(e.data.code, e.data.values, e.data.limit)); };`;
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const worker = new Worker(url);
    return new Promise<SandboxResult>((resolve) => {
      const done = (result: SandboxResult) => {
        clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        resolve(result);
      };
      const timer = setTimeout(
        () =>
          done({
            ...fail(
              values,
              `Your code ran for more than ${SANDBOX_TIMEOUT_MS / 1000} seconds and was stopped – is there an infinite loop?`,
            ),
            timedOut: true,
          }),
        SANDBOX_TIMEOUT_MS,
      );
      worker.onmessage = (e: MessageEvent<SandboxResult>) => done(e.data);
      worker.onerror = (e: ErrorEvent) => {
        e.preventDefault();
        done(fail(values, e.message || 'The code could not be run.'));
      };
      worker.postMessage({ code, values: [...values], limit: SANDBOX_OP_LIMIT });
    });
  }
}

function fail(values: readonly number[], error: string): SandboxResult {
  return { ops: [], final: [...values], error, truncated: false };
}
