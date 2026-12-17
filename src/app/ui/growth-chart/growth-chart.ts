import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { VisualState } from '../../shared/visual/visual-state';

export interface GrowthPoint {
  readonly x: number;
  readonly y: number;
}

export interface GrowthSeries {
  /** Stable identity – keeps the DOM nodes so points glide when data changes. */
  readonly id: string;
  readonly label: string;
  readonly state: VisualState;
  readonly points: readonly GrowthPoint[];
}

export type GrowthScale = 'linear' | 'log';

interface Tick {
  readonly v: number;
  readonly pos: number;
  readonly text: string;
}

/** Narrowest drawing width; below it the chart scrolls sideways instead of shrinking. */
const MIN_W = 520;
const H = 320;
const PAD = { left: 58, right: 74, top: 16, bottom: 40 };

/** Reference curves drawn on log–log axes (their slopes are what matters). */
const GUIDES: readonly { readonly label: string; readonly f: (n: number) => number }[] = [
  { label: 'log n', f: (n) => Math.log2(n) },
  { label: 'n', f: (n) => n },
  { label: 'n log n', f: (n) => n * Math.log2(n) },
  { label: 'n²', f: (n) => n * n },
];

/** Compact number for axis labels: 950, 1.2k, 3.4M. */
export function compact(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${+(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${+(v / 1e3).toFixed(1)}k`;
  return `${+v.toFixed(a < 10 && a % 1 ? 1 : 0)}`;
}

/** "Nice" round step for roughly `count` ticks across `max`. */
function niceStep(max: number, count: number): number {
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const r = raw / mag;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * mag;
}

/**
 * Line chart of measured operation counts against input size, on linear or log–log axes.
 * Presentational: series in, SVG out. Colours come from the shared `vs-*` states.
 */
@Component({
  selector: 'growth-chart',
  templateUrl: './growth-chart.html',
  styleUrl: './growth-chart.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrowthChart {
  readonly series = input.required<readonly GrowthSeries[]>();
  /** Every x value of the experiment – fixes the x axis so it does not jump while points appear. */
  readonly xs = input.required<readonly number[]>();
  readonly scale = input<GrowthScale>('linear');
  /** x value to mark with a vertical line (the size measured in this step). */
  readonly highlight = input<number | undefined>(undefined);
  readonly xLabel = input('input size n');
  readonly yLabel = input('operations');
  /** Upper y bound (e.g. the final maximum) so the axis does not rescale while points appear. */
  readonly yMax = input<number | undefined>(undefined);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  /**
   * Drawing width in CSS pixels. The viewBox follows the real width of the chart so text and
   * strokes keep their intended pixel size instead of scaling up on wide screens.
   */
  protected readonly W = signal(640);
  protected readonly H = H;
  protected readonly pad = PAD;
  protected readonly plotRight = computed(() => this.W() - PAD.right);
  protected readonly plotBottom = H - PAD.bottom;

  private readonly log = computed(() => this.scale() === 'log');

  private readonly xDomain = computed<[number, number]>(() => {
    const xs = this.xs().filter((x) => x > 0);
    if (!xs.length) return [1, 2];
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    return this.log() ? [lo, hi === lo ? lo * 2 : hi] : [0, hi];
  });

  private readonly yDomain = computed<[number, number]>(() => {
    const ys = this.series().flatMap((s) => s.points.map((p) => p.y));
    const top = Math.max(1, this.yMax() ?? 0, ...ys);
    if (!this.log()) return [0, top * 1.05];
    const positive = ys.filter((y) => y > 0);
    const low = positive.length ? Math.min(...positive) : 1;
    return [10 ** Math.floor(Math.log10(Math.max(1, low))), 10 ** Math.ceil(Math.log10(top))];
  });

  protected readonly sx = computed(() => {
    const [lo, hi] = this.xDomain();
    const span = this.plotRight() - PAD.left;
    return this.log()
      ? (x: number) =>
          PAD.left + ((Math.log(x) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * span
      : (x: number) => PAD.left + ((x - lo) / (hi - lo)) * span;
  });

  protected readonly sy = computed(() => {
    const [lo, hi] = this.yDomain();
    const span = this.plotBottom - PAD.top;
    return this.log()
      ? (y: number) =>
          this.plotBottom -
          ((Math.log(Math.max(y, lo)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * span
      : (y: number) => this.plotBottom - ((y - lo) / (hi - lo)) * span;
  });

  protected readonly xTicks = computed<Tick[]>(() => {
    const sx = this.sx();
    if (this.log()) {
      const xs = [...new Set(this.xs())].sort((a, b) => a - b);
      // thin out labels so they never overlap (≈ 46 px apart)
      const out: Tick[] = [];
      let last = -Infinity;
      for (const v of xs) {
        const pos = sx(v);
        if (pos - last >= 46) {
          out.push({ v, pos, text: compact(v) });
          last = pos;
        }
      }
      return out;
    }
    const [, hi] = this.xDomain();
    const step = niceStep(hi, 5);
    const out: Tick[] = [];
    for (let v = 0; v <= hi + 1e-9; v += step) out.push({ v, pos: sx(v), text: compact(v) });
    return out;
  });

  protected readonly yTicks = computed<Tick[]>(() => {
    const sy = this.sy();
    const [lo, hi] = this.yDomain();
    const out: Tick[] = [];
    if (this.log()) {
      for (let v = lo; v <= hi * 1.0001; v *= 10) out.push({ v, pos: sy(v), text: compact(v) });
      return out;
    }
    const step = niceStep(hi, 5);
    for (let v = 0; v <= hi + 1e-9; v += step) out.push({ v, pos: sy(v), text: compact(v) });
    return out;
  });

  /** Series with screen coordinates; zero counts are skipped on log axes. */
  protected readonly lines = computed(() => {
    const sx = this.sx();
    const sy = this.sy();
    const log = this.log();
    return this.series().map((s) => {
      const pts = s.points
        .filter((p) => !log || p.y > 0)
        .map((p) => ({ key: p.x, x: sx(p.x), y: sy(p.y), raw: p }));
      const last = pts[pts.length - 1];
      return {
        id: s.id,
        label: s.label,
        cls: `vs-${s.state}`,
        pts,
        d: pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(''),
        end: last,
      };
    });
  });

  /** End-of-line labels, nudged apart vertically so close lines never overprint each other. */
  protected readonly endLabels = computed(() => {
    const GAP = 13;
    const placed = this.lines()
      .filter((l) => !!l.end)
      .map((l) => ({ id: l.id, label: l.label, cls: l.cls, x: l.end!.x + 7, y: l.end!.y + 4 }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < placed.length; i++) {
      if (placed[i].y - placed[i - 1].y < GAP) placed[i].y = placed[i - 1].y + GAP;
    }
    // if the stack ran past the bottom axis, shift it back up
    const overflow = placed.length ? placed[placed.length - 1].y - (this.plotBottom + 4) : 0;
    if (overflow > 0) placed.forEach((p) => (p.y -= overflow));
    return placed;
  });

  /** Dashed reference curves, anchored at the lowest first point (log–log axes only). */
  protected readonly guides = computed(() => {
    if (!this.log()) return [];
    const firsts = this.series()
      .map((s) => s.points.find((p) => p.y > 0))
      .filter((p): p is GrowthPoint => !!p);
    if (!firsts.length) return [];
    const [x0, x1] = this.xDomain();
    const anchor = firsts.reduce((a, b) => (b.y < a.y ? b : a));
    const [ylo, yhi] = this.yDomain();
    const sx = this.sx();
    const sy = this.sy();
    return GUIDES.map((g) => {
      const k = anchor.y / g.f(anchor.x);
      const steps = 24;
      const pts: string[] = [];
      let endX = x0;
      let endY = anchor.y;
      for (let i = 0; i <= steps; i++) {
        const x = x0 * (x1 / x0) ** (i / steps);
        const y = k * g.f(x);
        if (y > yhi * 1.0001 || y < ylo) continue;
        pts.push(`${pts.length ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`);
        endX = x;
        endY = y;
      }
      return { label: g.label, d: pts.join(''), lx: sx(endX), ly: sy(endY), show: pts.length > 1 };
    }).filter((g) => g.show);
  });

  protected readonly marker = computed(() => {
    const h = this.highlight();
    return h === undefined ? undefined : this.sx()(h);
  });

  constructor() {
    afterNextRender(() => {
      const el = this.host.nativeElement;
      const measure = (): void => this.W.set(Math.max(MIN_W, Math.round(el.clientWidth)));
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      this.destroyRef.onDestroy(() => ro.disconnect());
    });
  }
}
