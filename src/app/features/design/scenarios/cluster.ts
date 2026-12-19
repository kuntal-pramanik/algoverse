import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { GraphPanel, graphPanel } from '../../../ui/scene-view/scene';

/** A machine, client or store drawn as a box (or a circle). */
export interface Box {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly sub?: string;
  readonly badge?: string;
  readonly state?: VisualState;
  /** Width of the box in px; defaults to 2.5 × the radius. */
  readonly width?: number;
  readonly round?: boolean;
}

/** A network connection between two boxes. */
export interface Link {
  readonly from: string;
  readonly to: string;
  readonly state?: VisualState;
  readonly dashed?: boolean;
  readonly directed?: boolean;
  readonly label?: string;
  readonly curve?: number;
}

/** A message travelling from one box to another; `at` is how far it got (0 = sender, 1 = receiver). */
export interface Message {
  /** Keep the same id while the message travels, so it slides from frame to frame. */
  readonly id: string | number;
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly sub?: string;
  readonly state?: VisualState;
  readonly at?: number;
  /** Moves the dot sideways (in px) so two messages on one link do not cover each other. */
  readonly shift?: number;
}

/** Radius of a message dot. */
export const MESSAGE_SIZE = 11;

/**
 * Servers with the messages between them: boxes, links and small dots in flight. Ids are stable, so
 * a message with the same id slides along its link from one step to the next.
 */
export function clusterPanel(
  label: string,
  boxes: readonly Box[],
  links: readonly Link[] = [],
  messages: readonly Message[] = [],
  radius = 24,
): GraphPanel {
  const at = new Map(boxes.map((b) => [b.id, b]));
  const nodes: GraphNodeDatum[] = boxes.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    label: b.label,
    sub: b.sub,
    badge: b.badge,
    state: b.state,
    shape: b.round ? 'circle' : 'rect',
    width: b.round ? undefined : b.width,
  }));
  for (const m of messages) {
    const a = at.get(m.from);
    const b = at.get(m.to);
    if (!a || !b) continue;
    const t = Math.min(1, Math.max(0, m.at ?? 0.5));
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const shift = m.shift ?? 0;
    nodes.push({
      id: `msg:${m.id}`,
      x: round(a.x + (b.x - a.x) * t - ((b.y - a.y) / len) * shift),
      y: round(a.y + (b.y - a.y) * t + ((b.x - a.x) / len) * shift),
      label: m.label,
      sub: m.sub,
      state: m.state ?? 'active',
      size: MESSAGE_SIZE,
    });
  }
  const seen = new Set<string>();
  const edges: GraphEdgeDatum[] = [];
  for (const l of links) {
    const id = `${l.from}>${l.to}`;
    if (seen.has(id) || !at.has(l.from) || !at.has(l.to)) continue;
    seen.add(id);
    edges.push({
      id,
      from: l.from,
      to: l.to,
      state: l.state,
      dashed: l.dashed,
      directed: l.directed,
      label: l.label,
      curve: l.curve,
    });
  }
  return graphPanel(label, nodes, edges, radius);
}

/** `n` points on a circle around (cx, cy), the first at the top, going clockwise. */
export function onCircle(n: number, cx: number, cy: number, r: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => ({
    x: round(cx + r * Math.sin((2 * Math.PI * i) / n)),
    y: round(cy - r * Math.cos((2 * Math.PI * i) / n)),
  }));
}

/** `n` points in a row centred on `cx`, `gap` px apart. */
export function inRow(n: number, cx: number, y: number, gap: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => ({ x: round(cx + (i - (n - 1) / 2) * gap), y }));
}

/** `n` points in a column centred on `cy`, `gap` px apart. */
export function inColumn(
  n: number,
  x: number,
  cy: number,
  gap: number,
): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => ({ x, y: round(cy + (i - (n - 1) / 2) * gap) }));
}

const round = (v: number): number => Math.round(v * 10) / 10;
