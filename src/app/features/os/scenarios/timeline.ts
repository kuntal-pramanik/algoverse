import { Frame } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SpansPanel } from '../../../ui/scene-view/scene';

interface Bar {
  readonly row: number;
  readonly from: number;
  to: number;
  readonly state: VisualState;
}

/**
 * Collects what each process did over time. `pivot` bars are work: they turn `active` while the
 * process is working and `found` when it is finished.
 */
export class Timeline {
  private readonly bars: Bar[] = [];

  constructor(private readonly names: readonly string[]) {}

  /** Adds a bar; one that continues the previous bar of its row makes that one longer. */
  add(row: number, from: number, to: number, state: VisualState = 'pivot'): void {
    if (to <= from) return;
    const last = this.bars.filter((b) => b.row === row).at(-1);
    if (last?.to === from && last.state === state) last.to = to;
    else this.bars.push({ row, from, to, state });
  }

  /** `P1 0-5` for every bar with this state, in the order they began. */
  list(state: VisualState = 'pivot'): string[] {
    return this.bars
      .filter((b) => b.state === state)
      .map((b) => `${this.names[b.row]} ${b.from}-${b.to}`);
  }

  panel(
    now: number,
    working: (row: number) => boolean,
    finished: (row: number) => boolean,
  ): SpansPanel {
    return {
      kind: 'spans',
      label: 'timeline',
      min: 0,
      max: now,
      now,
      rows: this.names,
      spans: this.bars.map((b) => {
        let state = b.state;
        if (state === 'pivot') {
          if (finished(b.row)) state = 'found';
          else if (b.to === now && working(b.row)) state = 'active';
        }
        return {
          id: `${this.names[b.row]}@${b.from}`,
          label: b.state === 'default' ? '' : String(b.to - b.from),
          from: b.from,
          to: b.to,
          state,
          row: b.row,
        };
      }),
    };
  }
}

/** Gives all time axes of a run the same length; it is known only at the end. */
export const fitTime = (frames: readonly Frame<Scene>[], end: number): Frame<Scene>[] =>
  frames.map((f) => ({
    ...f,
    state: {
      ...f.state,
      panels: f.state.panels.map((p) => (p.kind === 'spans' ? { ...p, max: end } : p)),
    },
  }));
