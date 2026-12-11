/** One operation recorded while the learner's code ran. */
export type SandboxOp =
  | { readonly op: 'compare'; readonly i: number; readonly j: number; readonly r: number }
  | { readonly op: 'swap'; readonly i: number; readonly j: number };

export interface SandboxResult {
  readonly ops: readonly SandboxOp[];
  /** Array after the code finished (or stopped). */
  readonly final: readonly number[];
  /** Error message if the code threw (syntax error, bad index …). */
  readonly error: string | null;
  /** The operation limit was reached before the code finished. */
  readonly truncated: boolean;
  /** The code ran too long and was stopped (set by the runner, not by `executeSandbox`). */
  readonly timedOut?: boolean;
}

/** Most operations recorded per run (one animation frame each). */
export const SANDBOX_OP_LIMIT = 3000;

/**
 * Runs the learner's function body with `n`, `compare(i, j)` and `swap(i, j)` and records
 * every call. It must stay completely self-contained: the runner turns it into source text
 * (`executeSandbox.toString()`) and runs it inside an isolated Web Worker, so it may only use
 * its parameters and built-in globals.
 */
export function executeSandbox(
  code: string,
  values: readonly number[],
  limit: number,
): SandboxResult {
  const a = values.slice();
  const n = a.length;
  const ops: SandboxOp[] = [];
  let error: string | null = null;
  let truncated = false;
  const LIMIT = '__sandbox_limit__';
  const check = (name: string, i: unknown): number => {
    if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= n) {
      throw new RangeError(`${name} index ${String(i)} is outside 0 … ${n - 1}`);
    }
    return i;
  };
  const room = (): void => {
    if (ops.length >= limit) throw new Error(LIMIT);
  };
  const compare = (i: unknown, j: unknown): number => {
    const x = check('compare', i);
    const y = check('compare', j);
    room();
    const r = Math.sign(a[x] - a[y]);
    ops.push({ op: 'compare', i: x, j: y, r });
    return r;
  };
  const swap = (i: unknown, j: unknown): void => {
    const x = check('swap', i);
    const y = check('swap', j);
    room();
    const t = a[x];
    a[x] = a[y];
    a[y] = t;
    ops.push({ op: 'swap', i: x, j: y });
  };
  try {
    const fn = new Function('n', 'compare', 'swap', '"use strict";\n' + code) as (
      n: number,
      compare: (i: unknown, j: unknown) => number,
      swap: (i: unknown, j: unknown) => void,
    ) => unknown;
    fn(n, compare, swap);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (message === LIMIT) truncated = true;
    else error = `${e instanceof Error ? e.name : 'Error'}: ${message}`;
  }
  return { ops, final: a, error, truncated };
}

/** Ready-made function bodies for the editor. */
export const SANDBOX_EXAMPLES: readonly {
  readonly id: string;
  readonly label: string;
  readonly code: string;
}[] = [
  {
    id: 'bubble',
    label: 'Bubble sort',
    code: `// Bubble sort: compare neighbours and swap them when they are out of order.
for (let i = 0; i < n - 1; i++) {
  for (let j = 0; j < n - 1 - i; j++) {
    if (compare(j, j + 1) > 0) swap(j, j + 1);
  }
}`,
  },
  {
    id: 'selection',
    label: 'Selection sort',
    code: `// Selection sort: find the smallest remaining value and swap it into place.
for (let i = 0; i < n - 1; i++) {
  let min = i;
  for (let j = i + 1; j < n; j++) {
    if (compare(j, min) < 0) min = j;
  }
  if (min !== i) swap(i, min);
}`,
  },
  {
    id: 'insertion',
    label: 'Insertion sort',
    code: `// Insertion sort: walk each new value left until it is in order.
for (let i = 1; i < n; i++) {
  for (let j = i; j > 0 && compare(j - 1, j) > 0; j--) {
    swap(j - 1, j);
  }
}`,
  },
  {
    id: 'buggy',
    label: 'Find the bug',
    code: `// This "sort" has a bug – run it, see what goes wrong, then fix it.
for (let i = 0; i < n - 1; i++) {
  if (compare(i, i + 1) > 0) swap(i, i + 1);
}`,
  },
];
