import { Signal, computed, signal } from '@angular/core';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const MAX_ZOOM = 12;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Zoomed part of a drawing. The centre is kept as a fraction of the full drawing, so the view stays
 * on the same spot while the drawing itself grows from step to step.
 */
export class ZoomView {
  private readonly _zoom = signal(1);
  private readonly centre = signal({ x: 0.5, y: 0.5 });
  readonly zoom = this._zoom.asReadonly();

  readonly box: Signal<Box>;

  constructor(private readonly full: Signal<Box>) {
    this.box = computed(() => {
      const f = this.full();
      const z = this._zoom();
      if (z === 1) return f;
      const [w, h] = [f.w / z, f.h / z];
      const c = this.centre();
      return {
        x: f.x + clamp(c.x * f.w - w / 2, 0, f.w - w),
        y: f.y + clamp(c.y * f.h - h / 2, 0, f.h - h),
        w,
        h,
      };
    });
  }

  /** Multiplies the zoom, keeping the drawing point `at` (default: the middle) where it is. */
  by(factor: number, at?: { x: number; y: number }): void {
    const old = this.box();
    const z = clamp(this._zoom() * factor, 1, MAX_ZOOM);
    const p = at ?? { x: old.x + old.w / 2, y: old.y + old.h / 2 };
    const shrink = this._zoom() / z;
    this._zoom.set(z);
    this.lookAt(p.x + (old.x + old.w / 2 - p.x) * shrink, p.y + (old.y + old.h / 2 - p.y) * shrink);
  }

  /** Moves the view by a distance in drawing units. */
  pan(dx: number, dy: number): void {
    const b = this.box();
    this.lookAt(b.x + b.w / 2 + dx, b.y + b.h / 2 + dy);
  }

  /** Centres the view on a drawing point (e.g. a click on the minimap). */
  centreOn(x: number, y: number): void {
    this.lookAt(x, y);
  }

  fit(): void {
    this._zoom.set(1);
    this.centre.set({ x: 0.5, y: 0.5 });
  }

  private lookAt(x: number, y: number): void {
    const f = this.full();
    const half = 0.5 / this._zoom();
    this.centre.set({
      x: clamp((x - f.x) / f.w, half, 1 - half),
      y: clamp((y - f.y) / f.h, half, 1 - half),
    });
  }
}
