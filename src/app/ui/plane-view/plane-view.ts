import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VisualState } from '../../shared/visual/visual-state';

export interface PlanePoint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly label?: string;
  readonly state?: VisualState;
}
export interface PlaneSegment {
  readonly id: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly state?: VisualState;
  readonly dashed?: boolean;
}
export interface PlaneRegion {
  readonly id: string;
  readonly points: readonly (readonly [number, number])[];
  readonly state?: VisualState;
}
/** Everything on the plane, in 0–100 coordinates with y pointing up. */
export interface PlaneData {
  readonly points: readonly PlanePoint[];
  readonly segments?: readonly PlaneSegment[];
  readonly regions?: readonly PlaneRegion[];
  /** Vertical sweep line at this x. */
  readonly sweepX?: number;
}

const W = 640;
const H = 420;
const PAD = 28;
const sx = (x: number) => PAD + (x / 100) * (W - 2 * PAD);
const sy = (y: number) => H - PAD - (y / 100) * (H - 2 * PAD);

/** SVG coordinate plane with points, segments, regions and a sweep line. */
@Component({
  selector: 'plane-view',
  templateUrl: './plane-view.html',
  styleUrl: './plane-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaneView {
  readonly data = input.required<PlaneData>();

  protected readonly viewBox = `0 0 ${W} ${H}`;
  protected readonly ticks = [0, 20, 40, 60, 80, 100];
  protected readonly sx = sx;
  protected readonly sy = sy;

  protected readonly regions = computed(() =>
    (this.data().regions ?? []).map((r) => ({
      id: r.id,
      cls: `vs-${r.state ?? 'default'}`,
      points: r.points.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' '),
    })),
  );
  protected readonly segments = computed(() =>
    (this.data().segments ?? []).map((s) => ({ s, cls: `vs-${s.state ?? 'default'}` })),
  );
  protected readonly points = computed(() =>
    this.data().points.map((p) => ({ p, cls: `vs-${p.state ?? 'default'}` })),
  );
}
