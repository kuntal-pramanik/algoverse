export type LabTool = 'search' | 'graph' | 'table';
export type LabValue = number | string | boolean | null;

/** Everything the learner's function gets, in a form that can be posted to a worker. */
export interface LabInput {
  readonly tool: LabTool;
  /** Parameter names of the learner's function, tools included. */
  readonly params: readonly string[];
  /** Plain parameters by name. */
  readonly values: Readonly<Record<string, unknown>>;
  /** `search`: the hidden sorted list. */
  readonly list?: readonly number[];
  /** `graph`: neighbours with weights. */
  readonly links?: Readonly<Record<string, readonly (readonly [string, number])[]>>;
  /** `table`: size of the table to fill. */
  readonly rows?: number;
  readonly cols?: number;
}

/** One recorded call of a tool. */
export interface LabOp {
  readonly name: string;
  readonly args: readonly (number | string)[];
  readonly result: LabValue;
}

export interface LabResult {
  readonly ops: readonly LabOp[];
  /** What the function returned. */
  readonly returned: LabValue;
  readonly error: string | null;
  /** The call limit was reached. */
  readonly truncated: boolean;
}

/** Most tool calls recorded per run (one animation frame each). */
export const LAB_OP_LIMIT = 1500;

/**
 * Runs the learner's function body and records every call of its tools. Like `executeSandbox` it must
 * stay self-contained: it is turned into source text and runs inside an isolated Web Worker. That
 * also rules out syntax the bundler replaces with a helper function, such as object spread.
 */
export function executeLab(code: string, input: LabInput, limit: number): LabResult {
  const ops: LabOp[] = [];
  const LIMIT = '__lab_limit__';
  const record = (
    name: string,
    args: (number | string)[],
    result: number | string | boolean | null,
  ): void => {
    if (ops.length >= limit) throw new Error(LIMIT);
    ops.push({ name, args, result });
  };
  const index = (name: string, i: unknown, size: number): number => {
    if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= size)
      throw new RangeError(`${name}: ${String(i)} is outside 0 … ${size - 1}`);
    return i;
  };
  const tools: Record<string, unknown> = Object.assign({}, input.values);
  if (input.tool === 'search') {
    const list = input.list ?? [];
    tools['peek'] = (i: unknown) => {
      const x = index('peek', i, list.length);
      record('peek', [x], list[x]);
      return list[x];
    };
  }
  if (input.tool === 'graph') {
    const links = input.links ?? {};
    const vertex = (name: string, v: unknown): string => {
      if (typeof v !== 'string' || !Object.hasOwn(links, v))
        throw new RangeError(`${name}: there is no vertex "${String(v)}"`);
      return v;
    };
    tools['neighbours'] = (v: unknown) => {
      const x = vertex('neighbours', v);
      const names = links[x].map((l) => l[0]);
      record('neighbours', [x], names.join(', '));
      return names;
    };
    tools['weight'] = (a: unknown, b: unknown) => {
      const x = vertex('weight', a);
      const y = vertex('weight', b);
      return links[x].find((l) => l[0] === y)?.[1] ?? Infinity;
    };
    tools['visit'] = (v: unknown) => {
      const x = vertex('visit', v);
      record('visit', [x], null);
    };
  }
  if (input.tool === 'table') {
    const rows = input.rows ?? 0;
    const cols = input.cols ?? 0;
    const table = new Map<string, number>();
    tools['get'] = (r: unknown, c: unknown) => {
      const y = index('get row', r, rows);
      const x = index('get column', c, cols);
      const v = table.get(y + ',' + x);
      if (v === undefined) throw new Error(`get(${y}, ${x}): this cell is still empty`);
      record('get', [y, x], v);
      return v;
    };
    tools['set'] = (r: unknown, c: unknown, v: unknown) => {
      const y = index('set row', r, rows);
      const x = index('set column', c, cols);
      if (typeof v !== 'number' || Number.isNaN(v))
        throw new TypeError(`set(${y}, ${x}): ${String(v)} is not a number`);
      table.set(y + ',' + x, v);
      record('set', [y, x], v);
    };
  }
  let returned: number | string | boolean | null = null;
  let error: string | null = null;
  let truncated = false;
  try {
    const fn = new Function(...input.params, '"use strict";\n' + code) as (
      ...args: unknown[]
    ) => unknown;
    const out = fn(...input.params.map((p) => tools[p]));
    returned =
      typeof out === 'number' || typeof out === 'string' || typeof out === 'boolean'
        ? out
        : out === undefined || out === null
          ? null
          : String(out);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (message === LIMIT) truncated = true;
    else error = `${e instanceof Error ? e.name : 'Error'}: ${message}`;
  }
  return { ops, returned, error, truncated };
}
