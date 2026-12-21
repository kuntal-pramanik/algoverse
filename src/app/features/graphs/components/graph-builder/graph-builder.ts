import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { GraphPreset } from '../../../../data/mocks/graphs';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { MAX_CUSTOM_NODES } from '../../services/graph-parser';

export type BuilderTool = 'vertex' | 'edge' | 'move' | 'erase';

export interface BuilderNode {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export interface BuilderEdge {
  readonly from: string;
  readonly to: string;
  readonly w: number;
}

/** What "Use this graph" sends: an edge list for the parser plus the drawn positions. */
export interface DrawnGraph {
  readonly text: string;
  readonly positions: Readonly<Record<string, { x: number; y: number }>>;
}

/** Drawing area in SVG units (the SVG scales uniformly to the available width). */
export const BOARD_W = 640;
export const BOARD_H = 360;
const R = 20;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Visual graph editor: click to add vertices, drag between vertices to connect them, click an
 * edge to set its weight, drag to move, erase with the eraser. Emits the result as an edge list
 * (validated by the usual parser) plus the drawn vertex positions.
 */
@Component({
  selector: 'graph-builder',
  imports: [SegmentedControl],
  templateUrl: './graph-builder.html',
  styleUrl: './graph-builder.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphBuilder {
  /** Graph to start from (the one currently shown). */
  readonly initial = input<GraphPreset | undefined>(undefined);
  readonly error = input('');
  readonly useGraph = output<DrawnGraph>();

  protected readonly W = BOARD_W;
  protected readonly H = BOARD_H;
  protected readonly R = R;
  protected readonly maxNodes = MAX_CUSTOM_NODES;
  protected readonly tools: SegmentOption<BuilderTool>[] = [
    { id: 'vertex', label: 'Add vertex' },
    { id: 'edge', label: 'Connect' },
    { id: 'move', label: 'Move' },
    { id: 'erase', label: 'Erase' },
  ];

  readonly tool = signal<BuilderTool>('vertex');
  readonly nodes = signal<readonly BuilderNode[]>([]);
  readonly edges = signal<readonly BuilderEdge[]>([]);
  readonly directed = signal(false);
  readonly weighted = signal(true);
  /** Index of the edge whose weight is being edited. */
  readonly selected = signal<number | null>(null);
  protected readonly hint = signal('');

  /** Edge being dragged out of a vertex (Connect tool), or a vertex being moved. */
  private readonly drag = signal<
    { kind: 'edge'; from: string; x: number; y: number } | { kind: 'move'; id: string } | null
  >(null);
  private readonly board = viewChild<ElementRef<SVGSVGElement>>('board');

  protected readonly rubber = computed(() => {
    const d = this.drag();
    if (d?.kind !== 'edge') return null;
    const from = this.node(d.from);
    return from ? { x1: from.x, y1: from.y, x2: d.x, y2: d.y } : null;
  });

  protected readonly drawnEdges = computed(() =>
    this.edges().map((e, i) => {
      const a = this.node(e.from)!;
      const b = this.node(e.to)!;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      // stop the line at the target's rim so the arrow head stays visible
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      return {
        i,
        x1: a.x + ux * R,
        y1: a.y + uy * R,
        x2: b.x - ux * (R + (this.directed() ? 4 : 0)),
        y2: b.y - uy * (R + (this.directed() ? 4 : 0)),
        lx: (a.x + b.x) / 2,
        ly: (a.y + b.y) / 2,
        label: String(e.w),
        on: this.selected() === i,
        name: `${e.from}${this.directed() ? ' → ' : ' – '}${e.to}`,
      };
    }),
  );

  protected readonly selectedEdge = computed(() => {
    const i = this.selected();
    return i === null ? null : (this.drawnEdges()[i] ?? null);
  });

  /** Edge list in the parser's syntax ("A-B 4, B-C 2" or "A>B 4"). */
  readonly text = computed(() =>
    this.edges()
      .map(
        (e) => `${e.from}${this.directed() ? '>' : '-'}${e.to}${this.weighted() ? ' ' + e.w : ''}`,
      )
      .join(', '),
  );

  constructor() {
    effect(() => {
      const preset = this.initial();
      if (preset) untracked(() => this.load(preset));
    });
  }

  /** Replaces the drawing with a preset, scaled into the drawing area. */
  load(preset: GraphPreset): void {
    const xs = preset.nodes.map((n) => n.x);
    const ys = preset.nodes.map((n) => n.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const pad = 46;
    const scale = Math.min(
      (BOARD_W - 2 * pad) / Math.max(1, x1 - x0),
      (BOARD_H - 2 * pad) / Math.max(1, y1 - y0),
    );
    const ox = (BOARD_W - (x1 - x0) * scale) / 2;
    const oy = (BOARD_H - (y1 - y0) * scale) / 2;
    this.nodes.set(
      preset.nodes.map((n) => ({
        id: n.id,
        x: Math.round(ox + (n.x - x0) * scale),
        y: Math.round(oy + (n.y - y0) * scale),
      })),
    );
    this.edges.set(preset.edges.map((e) => ({ from: e.from, to: e.to, w: e.w ?? 1 })));
    this.directed.set(preset.directed);
    this.weighted.set(preset.weighted);
    this.selected.set(null);
    this.hint.set('');
  }

  clear(): void {
    this.nodes.set([]);
    this.edges.set([]);
    this.selected.set(null);
    this.hint.set('Click anywhere on the board to add the first vertex.');
  }

  // ── pointer handling (all in board coordinates) ──────────────────

  protected onDown(event: PointerEvent): void {
    const p = this.point(event);
    if (!p) return;
    const hit = this.nodeAt(p.x, p.y);
    const tool = this.tool();
    if (hit) {
      if (tool === 'erase') return this.removeNode(hit.id);
      if (tool === 'edge') {
        this.capture(event);
        this.drag.set({ kind: 'edge', from: hit.id, x: p.x, y: p.y });
        return;
      }
      // vertex and move tools drag existing vertices around
      this.capture(event);
      this.drag.set({ kind: 'move', id: hit.id });
      return;
    }
    const edge = this.edgeAt(p.x, p.y);
    if (edge !== null) {
      if (tool === 'erase') return this.removeEdge(edge);
      this.selected.set(edge);
      return;
    }
    this.selected.set(null);
    if (tool === 'vertex') this.addNode(p.x, p.y);
  }

  protected onMove(event: PointerEvent): void {
    const d = this.drag();
    if (!d) return;
    const p = this.point(event);
    if (!p) return;
    if (d.kind === 'edge') this.drag.set({ ...d, x: p.x, y: p.y });
    else this.moveNode(d.id, p.x, p.y);
  }

  protected onUp(event: PointerEvent): void {
    const d = this.drag();
    this.drag.set(null);
    if (d?.kind !== 'edge') return;
    const p = this.point(event);
    const target = p ? this.nodeAt(p.x, p.y) : undefined;
    if (target && target.id !== d.from) this.connect(d.from, target.id);
  }

  // ── editing operations (public for tests and keyboard-free use) ──

  addNode(x: number, y: number): void {
    const nodes = this.nodes();
    if (nodes.length >= MAX_CUSTOM_NODES) {
      this.hint.set(`At most ${MAX_CUSTOM_NODES} vertices keep the picture readable.`);
      return;
    }
    if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 2 * R + 8)) {
      this.hint.set('Too close to another vertex – click a little further away.');
      return;
    }
    const id = [...LETTERS].find((l) => !nodes.some((n) => n.id === l)) ?? `V${nodes.length}`;
    this.nodes.set([...nodes, { id, x: clampX(x), y: clampY(y) }]);
    this.hint.set(
      nodes.length === 0
        ? 'Add another vertex, then switch to Connect and drag from one vertex to another.'
        : '',
    );
  }

  connect(from: string, to: string): void {
    const exists = this.edges().some(
      (e) =>
        (e.from === from && e.to === to) || (!this.directed() && e.from === to && e.to === from),
    );
    if (exists) {
      this.hint.set(`${from} and ${to} are already connected.`);
      return;
    }
    this.edges.update((es) => [...es, { from, to, w: 1 }]);
    this.selected.set(this.edges().length - 1);
    this.hint.set(this.weighted() ? 'Set the weight of the new edge below.' : '');
  }

  moveNode(id: string, x: number, y: number): void {
    this.nodes.update((ns) =>
      ns.map((n) => (n.id === id ? { ...n, x: clampX(x), y: clampY(y) } : n)),
    );
  }

  removeNode(id: string): void {
    this.nodes.update((ns) => ns.filter((n) => n.id !== id));
    this.edges.update((es) => es.filter((e) => e.from !== id && e.to !== id));
    this.selected.set(null);
  }

  removeEdge(index: number): void {
    this.edges.update((es) => es.filter((_, i) => i !== index));
    this.selected.set(null);
  }

  setWeight(index: number, value: string): void {
    const w = Math.round(Number(value));
    if (!Number.isFinite(w) || Math.abs(w) > 999) return;
    this.edges.update((es) => es.map((e, i) => (i === index ? { ...e, w } : e)));
  }

  setDirected(on: boolean): void {
    this.directed.set(on);
    if (!on) {
      // two opposite one-way edges collapse into one road
      const seen = new Set<string>();
      this.edges.update((es) =>
        es.filter((e) => {
          const key = [e.from, e.to].sort().join('-');
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
      );
    }
  }

  submit(): void {
    if (!this.edges().length) {
      this.hint.set(
        'Connect at least two vertices first (Connect tool: drag from one to another).',
      );
      return;
    }
    const used = new Set(this.edges().flatMap((e) => [e.from, e.to]));
    const isolated = this.nodes().filter((n) => !used.has(n.id)).length;
    this.hint.set(isolated ? `${isolated} unconnected vertex(es) were left out.` : '');
    this.useGraph.emit({
      text: this.text(),
      positions: Object.fromEntries(this.nodes().map((n) => [n.id, { x: n.x, y: n.y }])),
    });
  }

  // ── geometry helpers ─────────────────────────────────────────────

  private node(id: string): BuilderNode | undefined {
    return this.nodes().find((n) => n.id === id);
  }

  private nodeAt(x: number, y: number): BuilderNode | undefined {
    return this.nodes().find((n) => Math.hypot(n.x - x, n.y - y) <= R + 4);
  }

  private edgeAt(x: number, y: number): number | null {
    let best: number | null = null;
    let bestD = 9;
    this.edges().forEach((e, i) => {
      const a = this.node(e.from)!;
      const b = this.node(e.to)!;
      const d = distToSegment(x, y, a.x, a.y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  /** Pointer position in board units (the SVG keeps the board's aspect ratio). */
  private point(event: PointerEvent): { x: number; y: number } | null {
    const svg = this.board()?.nativeElement;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      x: ((event.clientX - r.left) / r.width) * BOARD_W,
      y: ((event.clientY - r.top) / r.height) * BOARD_H,
    };
  }

  private capture(event: PointerEvent): void {
    const el = event.currentTarget as Element | null;
    if (el && 'setPointerCapture' in el) {
      try {
        (el as Element & { setPointerCapture(id: number): void }).setPointerCapture(
          event.pointerId,
        );
      } catch {
        /* synthetic events have no active pointer */
      }
    }
  }
}

const clampX = (x: number) => Math.round(Math.min(BOARD_W - R - 4, Math.max(R + 4, x)));
const clampY = (y: number) => Math.round(Math.min(BOARD_H - R - 4, Math.max(R + 4, y)));

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
