/** One call in a recursion tree. */
export interface CallNode {
  readonly id: number;
  /** Full call, e.g. `mergeSort(0, 13)`. */
  readonly label: string;
  /** Compact label for the tree, e.g. `0–13`. */
  readonly short: string;
  readonly parent: number | null;
  readonly depth: number;
  /**
   * What the call returned. Written once, when the call returns – frames recorded earlier only
   * show results for calls that are already finished, so they never see a future value.
   */
  result?: string;
}

/**
 * Recursion state at one frame. `nodes` is shared (append-only) between the frames of a run to
 * keep snapshots cheap: a frame only uses the first `size` nodes.
 */
export interface CallSnapshot {
  readonly nodes: readonly CallNode[];
  readonly size: number;
  /** Ids of the calls currently running, outermost first (the last one is executing). */
  readonly stack: readonly number[];
}

export type CallStatus = 'running' | 'waiting' | 'done';

/** Status of node `id` in a snapshot: executing (top), waiting on the stack, or returned. */
export function callStatus(s: CallSnapshot, id: number): CallStatus {
  const at = s.stack.indexOf(id);
  if (at === -1) return 'done';
  return at === s.stack.length - 1 ? 'running' : 'waiting';
}

/** Records recursive calls while an engine runs; attach `snapshot()` to each frame. */
export class CallTracker {
  private readonly nodes: CallNode[] = [];
  private readonly stack: number[] = [];

  /** Pushes a call and returns its id. */
  enter(label: string, short = label): number {
    const parent = this.stack.length ? this.stack[this.stack.length - 1] : null;
    const id = this.nodes.length;
    this.nodes.push({ id, label, short, parent, depth: this.stack.length });
    this.stack.push(id);
    return id;
  }

  /** Pops the innermost call, optionally recording what it returned. */
  exit(result?: string): void {
    const id = this.stack.pop();
    if (id !== undefined && result !== undefined) this.nodes[id].result = result;
  }

  get depth(): number {
    return this.stack.length;
  }

  snapshot(): CallSnapshot {
    return { nodes: this.nodes, size: this.nodes.length, stack: [...this.stack] };
  }
}
