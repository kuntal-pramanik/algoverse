import { computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Query parameters of the current address. */
export type SharedParams = Readonly<Record<string, string | undefined>>;

/** Parameters of the link itself (step, bookmarks, embedding) rather than of the page's input. */
export const LINK_PARAMS: readonly string[] = ['step', 'marks'];

/**
 * Restores a page's input from a shared link. `restore` runs once, only when the address carries
 * something besides the {@link LINK_PARAMS}. Call it in the page constructor *after* the effect that selects the
 * algorithm from the route, so the input is applied to the right one.
 */
export function restoreShared(restore: (params: SharedParams) => void): void {
  const map = inject(ActivatedRoute).snapshot.queryParamMap;
  const keys = map.keys.filter((k) => !LINK_PARAMS.includes(k));
  if (!keys.length) return;
  const params = Object.fromEntries(keys.map((k) => [k, map.get(k) ?? undefined]));
  let done = false;
  effect(() => {
    if (done) return;
    done = true;
    untracked(() => restore(params));
  });
}

/** Links replay at most this many operations (a guard against absurd hand-made addresses). */
export const MAX_SHARED_OPS = 500;

/** An operation reports failure with `false` or an error text; anything else counts as done. */
export type OpHandler = (...args: string[]) => unknown;

export interface OpHistoryOptions {
  /** Operations that only look at the structure: they are forgotten once another one runs. */
  readonly reads?: readonly string[];
  /** Operations that start over, so everything before them can be forgotten… */
  readonly fresh?: readonly string[];
  /** …except these settings (variant, capacity, order…), which outlive a fresh start. */
  readonly settings?: readonly string[];
}

const escape = (s: string) => s.replace(/[%;:]/g, (c) => encodeURIComponent(c));
const unescape = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/**
 * Operations run on a data structure, kept as short text so a shared link can replay them
 * (`ops=build:5,3,8;insert:4`). Replaying – instead of storing the final values – brings back the
 * exact same shape, colours and animation. Create it in an injection context (a page field).
 */
export class OpHistory {
  private readonly log = signal<readonly (readonly string[])[]>([]);

  /** Parameters for `<visualizer-template [share]>`. */
  readonly share = computed(() => ({
    ops: this.log()
      .map((op) => op.map(escape).join(':'))
      .join(';'),
  }));

  constructor(
    private readonly handlers: Readonly<Record<string, OpHandler>>,
    private readonly options: OpHistoryOptions = {},
  ) {
    restoreShared((p) => this.replay(p['ops'] ?? ''));
  }

  /** Runs an operation and remembers it when it was accepted. Returns the error text, or ''. */
  run(id: string, ...args: string[]): string {
    if (!Object.hasOwn(this.handlers, id)) return '';
    const result = this.handlers[id](...args);
    if (result === false) return '';
    if (typeof result === 'string' && result) return result;
    const { reads = [], fresh = [], settings = [] } = this.options;
    this.log.update((log) => {
      let kept = log.filter((op) => !reads.includes(op[0]));
      if (fresh.includes(id)) kept = kept.filter((op) => settings.includes(op[0]));
      return [...kept, [id, ...args]];
    });
    return '';
  }

  private replay(text: string): void {
    for (const op of text.split(';').filter(Boolean).slice(0, MAX_SHARED_OPS)) {
      const [id, ...args] = op.split(':').map(unescape);
      this.run(id, ...args);
    }
  }
}
