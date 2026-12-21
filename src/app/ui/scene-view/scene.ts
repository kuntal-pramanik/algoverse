import { layoutTree } from '../../shared/geometry/tree-layout';
import { CallTracker } from '../../shared/player/calls';
import { Frame, FrameRecorder, VarValue } from '../../shared/player/frame';
import { VisualState } from '../../shared/visual/visual-state';
import { CellDatum, CellPointer } from '../array-cells/array-cells';
import { BarDatum } from '../bar-chart/bar-chart';
import { GraphEdgeDatum, GraphNodeDatum } from '../graph-canvas/graph-canvas';
import { MatrixCell } from '../matrix-grid/matrix-grid';
import { PlaneData } from '../plane-view/plane-view';
import { SpanDatum } from '../span-chart/span-chart';

export interface CellsPanel {
  readonly kind: 'cells';
  readonly label: string;
  readonly cells: readonly CellDatum[];
  readonly pointers?: readonly CellPointer[];
  readonly size?: number;
}
export interface BarsPanel {
  readonly kind: 'bars';
  readonly label: string;
  readonly bars: readonly BarDatum[];
  readonly max?: number;
  readonly height?: number;
}
export interface GraphPanel {
  readonly kind: 'graph';
  readonly label: string;
  readonly nodes: readonly GraphNodeDatum[];
  readonly edges: readonly GraphEdgeDatum[];
  readonly radius?: number;
}
export interface MatrixPanel {
  readonly kind: 'matrix';
  readonly label: string;
  readonly rows: readonly (readonly MatrixCell[])[];
  readonly rowHeaders?: readonly string[];
  readonly colHeaders?: readonly string[];
  readonly cellSize?: number;
}
export interface SpansPanel {
  readonly kind: 'spans';
  readonly label: string;
  readonly spans: readonly SpanDatum[];
  readonly min: number;
  readonly max: number;
  /** Named rows; spans choose theirs with `row`. */
  readonly rows?: readonly string[];
  readonly now?: number;
}
export interface PlanePanel extends PlaneData {
  readonly kind: 'plane';
  readonly label: string;
}

/** One labelled drawing on a scene; every kind maps to a ui renderer. */
export type ScenePanel =
  CellsPanel | BarsPanel | GraphPanel | MatrixPanel | SpansPanel | PlanePanel;

export interface SceneChip {
  readonly label: string;
  readonly value: string | number;
}

/** One of two algorithms shown side by side. */
export interface SceneLane {
  readonly title: string;
  /** The lane's own explanation of its current step. */
  readonly note: string;
  readonly badge: string;
  readonly done: boolean;
  /** Won the comparison. */
  readonly best: boolean;
  /** Did the most work of all lanes (input cases). */
  readonly worst?: boolean;
  readonly scene: Scene;
}

/** Snapshot of everything on the canvas at one step: a few chips and labelled drawings. */
export interface Scene {
  readonly chips?: readonly SceneChip[];
  readonly panels: readonly ScenePanel[];
  /** Compare mode: scenes shown next to each other. */
  readonly lanes?: readonly SceneLane[];
}

export type Marks = Readonly<Record<number, VisualState | undefined>>;
export type Vars = Record<string, VarValue>;

/** Row of boxes; `marks` colours them by index. */
export function cellsPanel(
  label: string,
  values: readonly (string | number)[],
  marks: Marks = {},
  pointers: readonly CellPointer[] = [],
  captions?: readonly string[],
): CellsPanel {
  return {
    kind: 'cells',
    label,
    cells: values.map((value, i) => ({
      id: i,
      value,
      state: marks[i] ?? 'default',
      caption: captions?.[i],
    })),
    pointers,
  };
}

/** Like {@link cellsPanel}, but values keep their identity, so swaps slide. */
export function itemsPanel(
  label: string,
  items: readonly { readonly id: number; readonly value: string | number }[],
  marks: Marks = {},
  pointers: readonly CellPointer[] = [],
): CellsPanel {
  const cells = items.map((it, i) => ({ ...it, state: marks[i] ?? 'default' }));
  return { kind: 'cells', label, cells, pointers };
}

/** Table whose cells are coloured by `mark(row, col)`. */
export function matrixPanel(
  label: string,
  values: readonly (readonly (string | number)[])[],
  mark: (row: number, col: number) => VisualState | undefined = () => undefined,
  headers: { rows?: readonly string[]; cols?: readonly string[]; cellSize?: number } = {},
): MatrixPanel {
  return {
    kind: 'matrix',
    label,
    rows: values.map((row, r) =>
      row.map((value, c) => ({ value, state: mark(r, c) ?? 'default' })),
    ),
    rowHeaders: headers.rows,
    colHeaders: headers.cols,
    cellSize: headers.cellSize,
  };
}

export type NodeLook = Omit<GraphNodeDatum, 'x' | 'y'>;

const byId = (a: { id: string | number }, b: { id: string | number }) =>
  String(a.id).localeCompare(String(b.id), undefined, { numeric: true });

/** Graph drawing with a stable element order (so moving nodes animate). */
export const graphPanel = (
  label: string,
  nodes: readonly GraphNodeDatum[],
  edges: readonly GraphEdgeDatum[],
  radius?: number,
): GraphPanel => ({
  kind: 'graph',
  label,
  nodes: [...nodes].sort(byId),
  edges: [...edges].sort(byId),
  radius,
});

/** Tidy tree drawing. Binary trees pass `null` for a missing child. */
export function treePanel<T>(
  label: string,
  root: T | null | undefined,
  children: (node: T) => readonly (T | null | undefined)[],
  look: (node: T) => NodeLook,
  options: {
    xGap?: number;
    yGap?: number;
    radius?: number;
    edge?: (parent: T, child: T) => { state?: VisualState; label?: string } | undefined;
  } = {},
): GraphPanel {
  const { xGap = 56, yGap = 74, radius, edge } = options;
  const at = layoutTree(root, children, (n) => look(n).id, { xGap, yGap });
  const nodes: GraphNodeDatum[] = [];
  const edges: GraphEdgeDatum[] = [];
  const visit = (n: T): void => {
    const l = look(n);
    nodes.push({ ...l, ...at.get(l.id)! });
    for (const c of children(n)) {
      if (c === null || c === undefined) continue;
      const to = look(c).id;
      edges.push({ id: `${l.id}>${to}`, from: l.id, to, ...edge?.(n, c) });
      visit(c);
    }
  };
  if (root !== null && root !== undefined) visit(root);
  return graphPanel(label, nodes, edges, radius);
}

/** Records frames whose state is drawn by one `draw` callback at the moment of each step. */
export class SceneTracer {
  private readonly rec = new FrameRecorder<Scene>();
  /** Set for recursive algorithms so frames carry the call stack and recursion tree. */
  calls: CallTracker | undefined;

  constructor(private readonly draw: () => Scene) {}

  get truncated(): boolean {
    return this.rec.truncated;
  }

  snap(note: string, line = -1, vars: Vars = {}): void {
    this.rec.add({ state: this.draw(), note, line, vars, calls: this.calls?.snapshot() });
  }

  /** Adds the summary frame; it is shown even when the run hit the frame limit. */
  finish(note: string, line = -1, vars: Vars = {}): Frame<Scene>[] {
    const frames = this.rec.frames();
    if (this.rec.length && this.rec.truncated) frames.pop();
    frames.push({ state: this.draw(), note, line, vars, calls: this.calls?.snapshot() });
    return frames;
  }
}

export const plural = (n: number, one: string, many = one + 's'): string =>
  `${n} ${n === 1 ? one : many}`;
