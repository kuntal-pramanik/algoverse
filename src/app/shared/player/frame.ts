import { CallSnapshot } from './calls';

/** A value shown in the "calculations" panel. */
export type VarValue = string | number | boolean | null;

/** One immutable step of an algorithm animation. */
export interface Frame<S> {
  /** Fresh snapshot of everything the canvas needs to draw this step. */
  readonly state: S;
  /** Human explanation of what happens in this step. */
  readonly note: string;
  /** 0-based pseudocode line to highlight. */
  readonly line?: number;
  /** Live variables / calculations for this step. */
  readonly vars?: Readonly<Record<string, VarValue>>;
  /** Call stack and recursion tree, for recursive algorithms. */
  readonly calls?: CallSnapshot;
}

/** Upper bound for generated frames so exponential algorithms stay responsive. */
export const MAX_FRAMES = 4000;

/** Static description of an algorithm shown next to the canvas. */
export interface AlgorithmInfo {
  readonly id: string;
  readonly name: string;
  readonly pseudocode: readonly string[];
}

/** Small helper to collect frames with a hard cap. */
export class FrameRecorder<S> {
  private readonly list: Frame<S>[] = [];
  private _truncated = false;

  constructor(private readonly limit = MAX_FRAMES) {}

  get truncated(): boolean {
    return this._truncated;
  }

  get length(): number {
    return this.list.length;
  }

  /** Returns false once the cap is reached so loops can bail out early. */
  add(frame: Frame<S>): boolean {
    if (this.list.length >= this.limit) {
      this._truncated = true;
      return false;
    }
    this.list.push(frame);
    return true;
  }

  frames(): Frame<S>[] {
    return this.list;
  }
}
