import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { LAB_OP_LIMIT, LabInput, LabResult, executeLab } from '../../shared/sandbox/lab-exec';

/** How long the learner's code may run before the worker is stopped. */
export const LAB_TIMEOUT_MS = 2000;

/**
 * Runs learner code in a throw-away Web Worker: it cannot reach the page, and it is terminated after
 * the run or after `LAB_TIMEOUT_MS` (which also ends infinite loops).
 */
@Injectable({ providedIn: 'root' })
export class CodeRunner {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  run(code: string, input: LabInput): Promise<LabResult> {
    if (!this.browser || typeof Worker === 'undefined' || typeof Blob === 'undefined')
      return Promise.resolve(failed('Running your code needs a browser with Web Worker support.'));
    const source = `const run = ${executeLab.toString()};
self.onmessage = (e) => { self.postMessage(run(e.data.code, e.data.input, e.data.limit)); };`;
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const worker = new Worker(url);
    return new Promise<LabResult>((resolve) => {
      const done = (result: LabResult) => {
        clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        resolve(result);
      };
      const timer = setTimeout(
        () =>
          done(
            failed(
              `Your code ran for more than ${LAB_TIMEOUT_MS / 1000} seconds and was stopped – is there an infinite loop?`,
            ),
          ),
        LAB_TIMEOUT_MS,
      );
      worker.onmessage = (e: MessageEvent<LabResult>) => done(e.data);
      worker.onerror = (e: ErrorEvent) => {
        e.preventDefault();
        done(failed(e.message || 'The code could not be run.'));
      };
      worker.postMessage({ code, input, limit: LAB_OP_LIMIT });
    });
  }
}

const failed = (error: string): LabResult => ({ ops: [], returned: null, error, truncated: false });
