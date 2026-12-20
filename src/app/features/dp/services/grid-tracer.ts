import { CallTracker } from '../../../shared/player/calls';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';
import { DpState } from '../models/dp';

export type Vars = Record<string, VarValue>;
export type Mark = [number, number, VisualState];
export const INF = '∞';

/** Records a table being filled. Persistent cell states + per-frame marks. */
export class GridTracer {
  readonly rec = new FrameRecorder<DpState>();
  readonly values: (string | number)[][];
  readonly base: VisualState[][];
  readonly subs: (string | undefined)[][];
  marks: Mark[] = [];
  answer: string | undefined;

  constructor(
    rows: number,
    cols: number,
    private readonly rowHeaders?: string[],
    private readonly colHeaders?: string[],
    /** Recursive (memo) runs: every frame also carries the call stack. */
    private readonly calls?: CallTracker,
  ) {
    this.values = Array.from({ length: rows }, () => new Array<string | number>(cols).fill(''));
    this.base = Array.from({ length: rows }, () => new Array<VisualState>(cols).fill('default'));
    this.subs = Array.from({ length: rows }, () =>
      new Array<string | undefined>(cols).fill(undefined),
    );
  }

  set(r: number, c: number, v: string | number, base: VisualState = 'default', sub?: string): void {
    this.values[r][c] = v;
    this.base[r][c] = base;
    if (sub !== undefined) this.subs[r][c] = sub;
  }

  mark(...marks: Mark[]): void {
    this.marks = marks;
  }

  private state(): DpState {
    const over = new Map(this.marks.map(([r, c, s]) => [`${r},${c}`, s]));
    const table: MatrixCell[][] = this.values.map((row, r) =>
      row.map((value, c) => ({
        value,
        state: over.get(`${r},${c}`) ?? this.base[r][c],
        sub: this.subs[r][c],
      })),
    );
    return { table, rowHeaders: this.rowHeaders, colHeaders: this.colHeaders, answer: this.answer };
  }

  snap(note: string, line: number, vars: Vars = {}): boolean {
    return this.rec.add({
      state: this.state(),
      note,
      line,
      vars,
      calls: this.calls?.snapshot(),
    });
  }

  /** Final frame is always appended, even past the frame cap. */
  done(note: string, line: number, vars: Vars = {}): Frame<DpState>[] {
    this.marks = [];
    const frames = this.rec.frames();
    frames.push({
      state: this.state(),
      note: this.rec.truncated ? `${note} (frame limit reached)` : note,
      line,
      vars,
      calls: this.calls?.snapshot(),
    });
    return frames;
  }
}

export const range = (a: number, b: number): number[] =>
  b < a ? [] : Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const grid = (r: number, c: number, v: number): number[][] =>
  Array.from({ length: r }, () => new Array<number>(c).fill(v));
export const clamp = (x: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Math.round(Number(x) || 0)));
export const clean = (s: string): string =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10) || 'A';
export const fmt = (x: number): string => (Number.isFinite(x) ? String(x) : INF);
