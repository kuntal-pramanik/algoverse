import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Select, SelectOption } from '../select/select';
import { Tooltip } from '../tooltip/tooltip';

export const MAX_STAGE_ZOOM = 6;
export const MIN_STAGE_ZOOM = 0.5;
/** The levels the buttons and the level list step through. */
export const STAGE_LEVELS: readonly number[] = [0.5, 0.75, 0.9, 1, 1.5, 2, 3, 4, 6];
/** Movement in px before a press counts as dragging instead of a click. */
const DRAG_FROM = 4;
/** Largest minimap (px); it keeps the drawing's shape inside this box. */
const MINI_W = 150;
const MINI_H = 110;

interface Lens {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Zoom for any drawing: wraps the projected content and scales it from 50 % (to see all of a tall
 * drawing at once) to 600 % (buttons, the level list, Ctrl + wheel, the `zoomIn` / `zoomOut` / `fit`
 * methods). Zoomed in, it can be moved by dragging or scrolling, and a minimap shows a live miniature of the whole drawing with the visible part as a lens;
 * clicking or dragging on it moves the view there.
 *
 * Zooming freezes the drawing's width at its normal size and scales it with CSS `zoom`, so
 * responsive drawings grow or shrink as a whole instead of reflowing to the same width. DOM is only touched in event
 * handlers and after render, so it is safe during prerendering.
 */
@Component({
  selector: 'zoom-stage',
  imports: [Select, Tooltip],
  templateUrl: './zoom-stage.html',
  styleUrl: './zoom-stage.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.zoomed]': 'zoom() > 1', '[class.shrunk]': 'zoom() < 1' },
})
export class ZoomStage {
  /** Anything that changes when the drawing does (the current frame): redraws the minimap. */
  readonly frame = input<unknown>(undefined);

  private readonly port = viewChild.required<ElementRef<HTMLElement>>('port');
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  private readonly shot = viewChild<ElementRef<HTMLElement>>('shot');
  private readonly injector = inject(Injector);

  protected readonly zoom = signal(1);
  protected readonly maxZoom = MAX_STAGE_ZOOM;
  protected readonly minZoom = MIN_STAGE_ZOOM;
  /** The level list, with a free level (from Ctrl + wheel) added where it belongs. */
  protected readonly levels = computed<SelectOption<number>[]>(() => {
    const z = this.zoom();
    const all = STAGE_LEVELS.includes(z)
      ? STAGE_LEVELS
      : [...STAGE_LEVELS, z].sort((a, b) => a - b);
    return all.map((value) => ({ value, label: `${Math.round(value * 100)}%` }));
  });
  protected readonly lens = signal<Lens>({ x: 0, y: 0, w: 1, h: 1 });
  /** Minimap size (px) and the scale of the miniature in it. */
  protected readonly mini = signal({ w: MINI_W, h: MINI_H * 0.6, scale: 0.2 });
  protected readonly dragging = signal(false);
  /** Width of the drawing at zoom 1. */
  private natural = 0;
  private press: { x: number; y: number; left: number; top: number; id: number } | null = null;
  private dragged = false;
  private miniDrag = false;

  constructor() {
    // a new frame changes the drawing: redraw the miniature once the DOM shows it
    effect(() => {
      this.frame();
      if (untracked(this.zoom) > 1)
        afterNextRender(() => this.redraw(), { injector: this.injector });
    });
    // a click that ended a drag must not also press a button or pick a node in the drawing
    afterNextRender(() =>
      this.port().nativeElement.addEventListener(
        'click',
        (e) => {
          if (!this.dragged) return;
          this.dragged = false;
          e.stopPropagation();
          e.preventDefault();
        },
        true,
      ),
    );
  }

  /** Next level up. */
  zoomIn(): void {
    const z = this.zoom();
    this.set(STAGE_LEVELS.find((l) => l > z + 0.001) ?? MAX_STAGE_ZOOM);
  }

  /** Next level down. */
  zoomOut(): void {
    const z = this.zoom();
    this.set([...STAGE_LEVELS].reverse().find((l) => l < z - 0.001) ?? MIN_STAGE_ZOOM);
  }

  /** Back to 100 %. */
  fit(): void {
    this.set(1);
  }

  /** Multiplies the zoom, keeping the point under `at` (client px; default: the middle) in place. */
  by(factor: number, at?: { x: number; y: number }): void {
    this.set(this.zoom() * factor, at);
  }

  protected pick(level: number | undefined): void {
    if (level !== undefined) this.set(level);
  }

  /** Sets the zoom, keeping the point under `at` (client px; default: the middle) in place. */
  set(level: number, at?: { x: number; y: number }): void {
    const port = this.port().nativeElement;
    const content = this.content().nativeElement;
    const old = this.zoom();
    let z = Math.min(MAX_STAGE_ZOOM, Math.max(MIN_STAGE_ZOOM, Math.round(level * 100) / 100));
    // a free level next to 100 % snaps to it, so the drawing can go back to its normal layout
    if (Math.abs(z - 1) < 0.04) z = 1;
    if (z === old) return;
    if (z === 1) {
      content.style.zoom = '';
      content.style.width = '';
      port.style.height = '';
      port.scrollTo?.(0, 0);
      this.zoom.set(1);
      return;
    }
    if (old === 1) {
      this.natural = content.offsetWidth;
      content.style.width = `${this.natural}px`;
    }
    // zoomed in, the view keeps its height and scrolls; zoomed out, it shrinks with the drawing
    if (z > 1 && old <= 1) port.style.height = `${port.offsetHeight}px`;
    if (z < 1) port.style.height = '';
    if (z < 1) {
      content.style.zoom = String(z);
      this.zoom.set(z);
      return;
    }
    const box = port.getBoundingClientRect();
    const ax = at ? at.x - box.left : port.clientWidth / 2;
    const ay = at ? at.y - box.top : port.clientHeight / 2;
    const fx = (port.scrollLeft + ax) / old;
    const fy = (port.scrollTop + ay) / old;
    content.style.zoom = String(z);
    this.zoom.set(z);
    port.scrollLeft = fx * z - ax;
    port.scrollTop = fy * z - ay;
    this.measure();
    afterNextRender(() => this.redraw(), { injector: this.injector });
  }

  /** Where the visible part is, as fractions of the whole (scroll handler). */
  protected measure(): void {
    const p = this.port().nativeElement;
    const w = Math.max(1, p.scrollWidth);
    const h = Math.max(1, p.scrollHeight);
    this.lens.set({
      x: p.scrollLeft / w,
      y: p.scrollTop / h,
      w: Math.min(1, p.clientWidth / w),
      h: Math.min(1, p.clientHeight / h),
    });
    // the whole drawing at zoom 1, fitted into the minimap box
    const z = this.zoom();
    const scale = Math.min(MINI_W / (w / z), MINI_H / (h / z));
    this.mini.set({ w: (w / z) * scale, h: (h / z) * scale, scale });
  }

  /** Copies the drawing into the minimap, scaled down to fit it. */
  private redraw(): void {
    const shot = this.shot()?.nativeElement;
    if (!shot || this.zoom() === 1) return;
    this.measure();
    const copy = this.content().nativeElement.cloneNode(true) as HTMLElement;
    copy.style.zoom = String(this.mini().scale);
    copy.setAttribute('inert', '');
    copy.setAttribute('aria-hidden', 'true');
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    shot.replaceChildren(copy);
  }

  protected onWheel(event: WheelEvent): void {
    // plain scrolling moves the page (or the view); trackpad pinches arrive as Ctrl + wheel
    if (!(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    this.by(Math.exp(-event.deltaY * 0.004), { x: event.clientX, y: event.clientY });
  }

  protected onDown(event: PointerEvent): void {
    // a drawing that handles the press itself (painting walls…) keeps it
    if (this.zoom() === 1 || event.button || event.defaultPrevented) return;
    const p = this.port().nativeElement;
    this.dragged = false;
    this.press = {
      x: event.clientX,
      y: event.clientY,
      left: p.scrollLeft,
      top: p.scrollTop,
      id: event.pointerId,
    };
  }

  protected onMove(event: PointerEvent): void {
    const from = this.press;
    if (!from || event.pointerId !== from.id) return;
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
    if (!this.dragged && Math.hypot(dx, dy) < DRAG_FROM) return;
    if (!this.dragged) {
      this.dragged = true;
      this.dragging.set(true);
      try {
        (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
      } catch {
        // pointer already released
      }
    }
    const p = this.port().nativeElement;
    p.scrollLeft = from.left - dx;
    p.scrollTop = from.top - dy;
  }

  protected onUp(): void {
    this.press = null;
    this.dragging.set(false);
  }

  protected onMiniDown(event: PointerEvent): void {
    event.preventDefault();
    this.miniDrag = true;
    this.moveTo(event);
    try {
      (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    } catch {
      // a click without a drag still moved the view
    }
  }

  protected onMiniMove(event: PointerEvent): void {
    if (this.miniDrag) this.moveTo(event);
  }

  protected onMiniUp(): void {
    this.miniDrag = false;
  }

  /** Centres the view on the minimap point under the pointer. */
  private moveTo(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width || !box.height) return;
    const p = this.port().nativeElement;
    p.scrollLeft = ((event.clientX - box.left) / box.width) * p.scrollWidth - p.clientWidth / 2;
    p.scrollTop = ((event.clientY - box.top) / box.height) * p.scrollHeight - p.clientHeight / 2;
    this.measure();
  }
}
