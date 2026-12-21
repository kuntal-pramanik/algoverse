import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { VisualState } from '../../shared/visual/visual-state';
import { Tooltip } from '../tooltip/tooltip';
import { ZoomView } from './zoom-view';

export type NodeId = string | number;

export interface GraphNodeDatum {
  readonly id: NodeId;
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly state?: VisualState;
  /** Small text under the node (distance, height, balance factor…). */
  readonly sub?: string;
  /** Small pill above the node (index, rank, colour tag…). */
  readonly badge?: string;
  readonly shape?: 'circle' | 'rect';
  /** Width of a `rect` node in px (defaults to 2.5 × the radius). */
  readonly width?: number;
  /** Fill override for structures with intrinsic colour (red-black trees). */
  readonly tint?: 'red' | 'black';
  /** Radius of this node in px, when it differs from the canvas radius (e.g. a message in flight). */
  readonly size?: number;
}

export interface GraphEdgeDatum {
  readonly id: string;
  readonly from: NodeId;
  readonly to: NodeId;
  readonly label?: string;
  readonly state?: VisualState;
  readonly directed?: boolean;
  readonly dashed?: boolean;
  /** Bend amount in px (use for opposite-direction edge pairs). */
  readonly curve?: number;
}

interface PlacedEdge {
  readonly edge: GraphEdgeDatum;
  readonly d: string;
  readonly css: string;
  readonly lx: number;
  readonly ly: number;
  readonly cls: string;
}

/** Smaller drawings are readable as they are and get no zoom buttons. */
const ZOOM_FROM = 8;
/** States that mark the place of the action, most telling first. */
const FOLLOW: readonly VisualState[] = ['active', 'compare', 'swap', 'new', 'found'];
/** Movement in px before a press counts as dragging instead of a click. */
const DRAG_FROM = 4;

/**
 * Generic SVG node/edge renderer used for trees, graphs, tries and forests. Larger drawings can be
 * zoomed (buttons, Ctrl + wheel, pinch, + / − / 0 keys) and moved by dragging; while zoomed in, a
 * minimap shows the whole drawing and where the view is – click or drag on it to move there.
 */
@Component({
  selector: 'graph-canvas',
  imports: [Tooltip],
  templateUrl: './graph-canvas.html',
  styleUrl: './graph-canvas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphCanvas {
  readonly nodes = input.required<readonly GraphNodeDatum[]>();
  readonly edges = input<readonly GraphEdgeDatum[]>([]);
  readonly radius = input(22);
  /** Fixed viewport; when omitted the viewBox hugs the nodes. */
  readonly width = input<number | undefined>(undefined);
  readonly height = input<number | undefined>(undefined);
  readonly minHeight = input(260);
  readonly interactive = input(false);
  readonly nodeClick = output<NodeId>();
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly pane = viewChild.required<ElementRef<HTMLElement>>('pane');
  private readonly mini = viewChild<ElementRef<SVGSVGElement>>('mini');

  constructor() {
    afterRenderEffect(() => this.follow(this.nodes()));
  }

  /** Where the drawing is wider than the screen, keeps the node being worked on in view. */
  private follow(nodes: readonly GraphNodeDatum[]): void {
    const pane = this.pane().nativeElement;
    const room = pane.scrollWidth - pane.clientWidth;
    if (room <= 1 || !nodes.length) return;
    const hot =
      FOLLOW.map((s) => nodes.find((n) => n.state === s)).find((n) => !!n) ??
      nodes.reduce((a, b) => (b.y < a.y ? b : a)); // a tree starts at its root
    const { x, w } = this.full();
    const at = ((hot.x - x) / w) * pane.scrollWidth;
    const margin = Math.min(60, pane.clientWidth / 4);
    if (at > pane.scrollLeft + margin && at < pane.scrollLeft + pane.clientWidth - margin) return;
    pane.scrollTo({ left: at - pane.clientWidth / 2, behavior: 'smooth' });
  }

  /** The whole drawing; `view` is the part on screen. */
  protected readonly full = computed(() => {
    const pad = this.radius() + 26;
    const ns = this.nodes();
    const w = this.width();
    const h = this.height();
    if (w !== undefined && h !== undefined) return { x: 0, y: 0, w, h };
    if (!ns.length) return { x: 0, y: 0, w: 400, h: 200 };
    // wide rectangular nodes reach further to the sides than a circle would
    const half = Math.max(0, ...ns.map((n) => (n.width ?? 0) / 2 - this.radius()));
    const xs = ns.flatMap((n) => [n.x - half, n.x + half]);
    const ys = ns.map((n) => n.y);
    // loops and bent arrows reach beyond their nodes
    const at = new Map<NodeId, GraphNodeDatum>(ns.map((n) => [n.id, n]));
    for (const e of this.edges()) {
      const a = at.get(e.from);
      const b = at.get(e.to);
      if (!a || !b) continue;
      if (a === b) ys.push(a.y - this.radius() - LOOP);
      else if (e.curve) {
        const apex = bendApex(a, b, e.curve);
        xs.push(apex.x);
        ys.push(apex.y);
      }
    }
    const x = Math.min(...xs) - pad;
    const y = Math.min(...ys) - pad;
    return {
      x,
      y,
      w: Math.max(200, Math.max(...xs) + pad - x),
      h: Math.max(140, Math.max(...ys) + pad - y),
    };
  });

  protected readonly zoomer = new ZoomView(this.full);
  protected readonly view = this.zoomer.box;
  protected readonly zoomable = computed(
    () => this.nodes().length >= ZOOM_FROM || this.zoomer.zoom() > 1,
  );
  protected readonly dragging = signal(false);
  /** Pressed pointers: one drags, two pinch. */
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private moved = false;

  protected readonly viewBox = computed(() => {
    const v = this.view();
    return `${v.x} ${v.y} ${v.w} ${v.h}`;
  });

  /** Minimap: the whole drawing, straight edges only, and the part on screen as a lens. */
  protected readonly miniBox = computed(() => {
    const f = this.full();
    return `${f.x} ${f.y} ${f.w} ${f.h}`;
  });
  protected readonly miniEdges = computed(() => {
    const at = new Map<NodeId, GraphNodeDatum>(this.nodes().map((n) => [n.id, n]));
    return this.edges().flatMap((e) => {
      const a = at.get(e.from);
      const b = at.get(e.to);
      return a && b && a !== b ? [{ id: e.id, x1: a.x, y1: a.y, x2: b.x, y2: b.y }] : [];
    });
  });
  /** Wide drawings get a wide minimap, tall ones a tall one. */
  protected readonly miniRatio = computed(() => {
    const f = this.full();
    return Math.min(3, Math.max(0.6, f.w / f.h));
  });
  private miniDrag = false;

  protected readonly placedNodes = computed(() =>
    this.nodes().map((n) => ({
      node: n,
      cls: `vs-${n.state ?? 'default'}${n.tint ? ' tint-' + n.tint : ''}${n.size ? ' small' : ''}`,
      t: `translate(${n.x}px, ${n.y}px)`,
      r: n.size ?? this.radius(),
    })),
  );

  protected readonly placedEdges = computed<PlacedEdge[]>(() => {
    const byId = new Map<NodeId, GraphNodeDatum>(this.nodes().map((n) => [n.id, n]));
    const r = this.radius();
    const out: PlacedEdge[] = [];
    for (const e of this.edges()) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) continue;
      if (a === b) {
        out.push(selfLoop(e, a, r));
        continue;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const bend = e.curve ?? 0;
      // control point perpendicular to the segment
      const mx = (a.x + b.x) / 2 - uy * bend;
      const my = (a.y + b.y) / 2 + ux * bend;
      const startR = r + 1;
      const endR = e.directed ? r + 6 : r + 1;
      let sx: number, sy: number, ex: number, ey: number;
      if (bend) {
        const s = norm(mx - a.x, my - a.y);
        const t = norm(mx - b.x, my - b.y);
        sx = a.x + s.x * startR;
        sy = a.y + s.y * startR;
        ex = b.x + t.x * endR;
        ey = b.y + t.y * endR;
      } else {
        sx = a.x + ux * startR;
        sy = a.y + uy * startR;
        ex = b.x - ux * endR;
        ey = b.y - uy * endR;
      }
      const d = `M ${fx(sx)} ${fx(sy)} Q ${fx(mx)} ${fx(my)} ${fx(ex)} ${fx(ey)}`;
      // label sits on the curve midpoint (t = .5 of the quadratic)
      const lx = 0.25 * sx + 0.5 * mx + 0.25 * ex;
      const ly = 0.25 * sy + 0.5 * my + 0.25 * ey;
      out.push({ edge: e, d, css: `path("${d}")`, lx, ly, cls: `vs-${e.state ?? 'default'}` });
    }
    return out;
  });

  protected onMiniDown(event: PointerEvent): void {
    event.preventDefault();
    this.miniDrag = true;
    this.moveFromMini(event);
    try {
      (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    } catch {
      // the pointer is already gone: a click without a drag still moved the view
    }
  }

  protected onMiniMove(event: PointerEvent): void {
    if (this.miniDrag) this.moveFromMini(event);
  }

  protected onMiniUp(): void {
    this.miniDrag = false;
  }

  private moveFromMini(event: PointerEvent): void {
    const m = this.mini()?.nativeElement.getScreenCTM?.();
    if (m) this.zoomer.centreOn((event.clientX - m.e) / m.a, (event.clientY - m.f) / m.d);
  }

  /** + / − / 0 on the focused drawing, like the zoom buttons. */
  protected onKey(event: KeyboardEvent): void {
    if (!this.zoomable() || event.ctrlKey || event.metaKey || event.altKey) return;
    const act: Record<string, () => void> = {
      '+': () => this.zoomer.by(1.5),
      '=': () => this.zoomer.by(1.5),
      '-': () => this.zoomer.by(1 / 1.5),
      '0': () => this.zoomer.fit(),
    };
    const run = act[event.key];
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  }

  protected onNode(id: NodeId): void {
    if (this.interactive() && !this.moved) this.nodeClick.emit(id);
  }

  protected onWheel(event: WheelEvent): void {
    // plain scrolling keeps moving the page; trackpad pinches arrive as Ctrl + wheel
    if (!this.zoomable() || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    this.zoomer.by(Math.exp(-event.deltaY * 0.004), this.toDrawing(event.clientX, event.clientY));
  }

  protected onDown(event: PointerEvent): void {
    if (!this.zoomable() || event.button) return;
    this.moved = false;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  protected onMove(event: PointerEvent): void {
    const from = this.pointers.get(event.pointerId);
    if (!from) return;
    const to = { x: event.clientX, y: event.clientY };
    const other = [...this.pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const gap = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y) || 1;
      this.moved = true;
      this.zoomer.by(
        gap(to) / gap(from),
        this.toDrawing((to.x + other.x) / 2, (to.y + other.y) / 2),
      );
    } else {
      if (this.zoomer.zoom() === 1) return;
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      if (!this.moved && Math.hypot(dx, dy) < DRAG_FROM) return;
      if (!this.moved) (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
      this.moved = true;
      this.dragging.set(true);
      const scale = this.scale();
      this.zoomer.pan(-dx / scale, -dy / scale);
    }
    this.pointers.set(event.pointerId, to);
  }

  protected onUp(event: PointerEvent): void {
    this.pointers.delete(event.pointerId);
    if (!this.pointers.size) this.dragging.set(false);
  }

  /** Screen pixels per drawing unit. */
  private scale(): number {
    return this.svg().nativeElement.getScreenCTM?.()?.a || 1;
  }

  private toDrawing(x: number, y: number): { x: number; y: number } | undefined {
    const m = this.svg().nativeElement.getScreenCTM?.();
    return m ? { x: (x - m.e) / m.a, y: (y - m.f) / m.d } : undefined;
  }
}

const fx = (n: number): string => n.toFixed(1);
/** Height of a self-loop above its node. */
const LOOP = 34;

/** Middle of a bent arrow (t = .5 of the quadratic). */
function bendApex(a: GraphNodeDatum, b: GraphNodeDatum, bend: number): { x: number; y: number } {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  return { x: (a.x + b.x) / 2 - (uy * bend) / 2, y: (a.y + b.y) / 2 + (ux * bend) / 2 };
}

/** An arrow from a node back to itself: a small loop over the top. */
function selfLoop(edge: GraphEdgeDatum, n: GraphNodeDatum, r: number): PlacedEdge {
  const side = r * 0.6;
  const top = n.y - r - LOOP;
  const sy = n.y - r * 0.8;
  const ey = edge.directed ? sy - 5 : sy;
  const d = `M ${fx(n.x - side)} ${fx(sy)} C ${fx(n.x - side - 18)} ${fx(top)} ${fx(n.x + side + 18)} ${fx(top)} ${fx(n.x + side)} ${fx(ey)}`;
  return {
    edge,
    d,
    css: `path("${d}")`,
    lx: n.x,
    ly: top + 6,
    cls: `vs-${edge.state ?? 'default'}`,
  };
}
const norm = (x: number, y: number) => {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
};
