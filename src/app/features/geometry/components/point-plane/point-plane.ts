import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';
import { GeoState, PLANE_MAX, PLANE_MIN, Point } from '../../models/geometry';

const W = 640;
const H = 420;
const PAD = 28;

/** SVG plane (0–100 on both axes, y upwards) that draws points, segments, a divide line and a strip. */
@Component({
  selector: 'point-plane',
  templateUrl: './point-plane.html',
  styleUrl: './point-plane.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PointPlane {
  readonly points = input.required<readonly Point[]>();
  readonly state = input.required<GeoState>();
  readonly interactive = input(true);
  /** Emits plane coordinates of a click. */
  readonly add = output<{ x: number; y: number }>();

  protected readonly W = W;
  protected readonly H = H;
  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('svg');

  protected readonly sx = (x: number) =>
    PAD + ((x - PLANE_MIN) / (PLANE_MAX - PLANE_MIN)) * (W - 2 * PAD);
  protected readonly sy = (y: number) =>
    H - PAD - ((y - PLANE_MIN) / (PLANE_MAX - PLANE_MIN)) * (H - 2 * PAD);

  protected readonly ticks = [0, 20, 40, 60, 80, 100];

  protected readonly placed = computed(() => {
    const s = this.state();
    return this.points().map((p) => ({
      p,
      cx: this.sx(p.x),
      cy: this.sy(p.y),
      cls: `vs-${s.points[p.id] ?? 'default'}`,
      label: s.labels[p.id],
    }));
  });

  protected readonly lines = computed(() => {
    const byId = new Map(this.points().map((p) => [p.id, p]));
    return this.state()
      .segments.map((s) => {
        const a = byId.get(s.a);
        const b = byId.get(s.b);
        if (!a || !b) return null;
        return {
          ...s,
          x1: this.sx(a.x),
          y1: this.sy(a.y),
          x2: this.sx(b.x),
          y2: this.sy(b.y),
          cls: `vs-${s.state}`,
        };
      })
      .filter((l): l is NonNullable<typeof l> => l !== null);
  });

  protected readonly hull = computed(() => {
    const found = this.lines().filter((l) => l.state === 'found');
    if (found.length < 3) return null;
    return found.map((l) => `${l.x1},${l.y1}`).join(' ');
  });

  protected onClick(event: MouseEvent): void {
    if (!this.interactive()) return;
    const el = this.svg()?.nativeElement;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // the SVG keeps its aspect ratio (CSS aspect-ratio), so a linear map is exact
    const px = ((event.clientX - r.left) / r.width) * W;
    const py = ((event.clientY - r.top) / r.height) * H;
    const x = Math.round(PLANE_MIN + ((px - PAD) / (W - 2 * PAD)) * (PLANE_MAX - PLANE_MIN));
    const y = Math.round(PLANE_MIN + ((H - PAD - py) / (H - 2 * PAD)) * (PLANE_MAX - PLANE_MIN));
    if (x < PLANE_MIN || x > PLANE_MAX || y < PLANE_MIN || y > PLANE_MAX) return;
    this.add.emit({ x, y });
  }
}
