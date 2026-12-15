import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { VisualState } from '../../shared/visual/visual-state';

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

/** Generic SVG node/edge renderer used for trees, graphs, tries and forests. */
@Component({
  selector: 'graph-canvas',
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

  protected readonly view = computed(() => {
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
    const x = Math.min(...xs) - pad;
    const y = Math.min(...ys) - pad;
    return {
      x,
      y,
      w: Math.max(200, Math.max(...xs) + pad - x),
      h: Math.max(140, Math.max(...ys) + pad - y),
    };
  });

  protected readonly viewBox = computed(() => {
    const v = this.view();
    return `${v.x} ${v.y} ${v.w} ${v.h}`;
  });

  protected readonly placedNodes = computed(() =>
    this.nodes().map((n) => ({
      node: n,
      cls: `vs-${n.state ?? 'default'}${n.tint ? ' tint-' + n.tint : ''}`,
      t: `translate(${n.x}px, ${n.y}px)`,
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

  protected onNode(id: NodeId): void {
    if (this.interactive()) this.nodeClick.emit(id);
  }
}

const fx = (n: number): string => n.toFixed(1);
const norm = (x: number, y: number) => {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
};
