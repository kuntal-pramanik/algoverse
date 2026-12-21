import { CallTracker } from '../../../shared/player/calls';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { BNode, CellRow, OpResult, TreeModel, TreeState } from '../models/tree';

export type Marks = ReadonlyMap<number, VisualState>;

/** Builds a marks map; later entries win, undefined ids are skipped. */
export function mk(
  ...entries: [number | undefined | null, VisualState][]
): Map<number, VisualState> {
  const m = new Map<number, VisualState>();
  for (const [id, s] of entries) if (id !== undefined && id !== null) m.set(id, s);
  return m;
}

/** Marks every id in `path` as visited, then applies `extra`. */
export function pathMarks(
  path: readonly number[],
  ...extra: [number | undefined | null, VisualState][]
) {
  return mk(...path.map<[number, VisualState]>((id) => [id, 'visited']), ...extra);
}

export interface ViewOptions {
  readonly marks?: Marks;
  /** Edge highlight keyed by the *child* node id. */
  readonly edgeMarks?: Marks;
  readonly sub?: (n: BNode) => string | undefined;
  readonly tint?: (n: BNode) => 'red' | 'black' | undefined;
  readonly rows?: readonly CellRow[];
}

/** Converts a binary tree into positioned canvas nodes and edges. */
export function treeView(root: BNode | null, o: ViewOptions = {}): TreeState {
  const pos = layoutTree(
    root,
    (n) => (n.left || n.right ? [n.left, n.right] : []),
    (n) => n.id,
    { xGap: 54, yGap: 78 },
  );
  const nodes: GraphNodeDatum[] = [];
  const edges: GraphEdgeDatum[] = [];
  const walk = (n: BNode | null) => {
    if (!n) return;
    const p = pos.get(n.id)!;
    nodes.push({
      id: n.id,
      x: p.x,
      y: p.y,
      label: String(n.key),
      state: o.marks?.get(n.id),
      sub: o.sub?.(n),
      tint: o.tint?.(n),
    });
    for (const c of [n.left, n.right]) {
      if (!c) continue;
      edges.push({
        id: `e${c.id}`,
        from: n.id,
        to: c.id,
        state: o.edgeMarks?.get(c.id) ?? edgeFromNode(o.marks?.get(c.id)),
      });
      walk(c);
    }
  };
  walk(root);
  // keep a stable DOM order for transitions
  nodes.sort((a, b) => Number(a.id) - Number(b.id));
  return { nodes, edges, rows: o.rows };
}

/** An edge glows when the walk went through its child node. */
function edgeFromNode(s: VisualState | undefined): VisualState | undefined {
  return s === 'visited' || s === 'active' || s === 'compare' || s === 'found'
    ? 'active'
    : undefined;
}

export function cloneTree(n: BNode | null): BNode | null {
  if (!n) return null;
  return {
    id: n.id,
    key: n.key,
    height: n.height,
    color: n.color,
    left: cloneTree(n.left),
    right: cloneTree(n.right),
  };
}

/** Restores parent pointers after cloning (Red-Black trees need them). */
export function linkParents(n: BNode | null, parent: BNode | null = null): void {
  if (!n) return;
  n.parent = parent;
  linkParents(n.left, n);
  linkParents(n.right, n);
}

/** Mutable working copy used inside an engine operation. */
export interface WorkTree {
  root: BNode | null;
  nextId: number;
}

export function work(model: TreeModel): WorkTree {
  return { root: cloneTree(model.root), nextId: model.nextId };
}

export function newNode(t: WorkTree, key: number): BNode {
  return { id: t.nextId++, key, left: null, right: null, height: 1 };
}

/** Replaces `child` of `parent` (or the root) with `repl`. */
export function replaceChild(
  t: WorkTree,
  parent: BNode | null,
  child: BNode,
  repl: BNode | null,
): void {
  if (!parent) t.root = repl;
  else if (parent.left === child) parent.left = repl;
  else parent.right = repl;
}

/** Plain (unanimated) BST insert used to seed trees. */
export function plainInsert(t: WorkTree, key: number): void {
  if (!t.root) {
    t.root = newNode(t, key);
    return;
  }
  let cur = t.root;
  for (;;) {
    if (key === cur.key) return;
    const side = key < cur.key ? 'left' : 'right';
    const next = cur[side];
    if (!next) {
      cur[side] = newNode(t, key);
      return;
    }
    cur = next;
  }
}

export function inorderKeys(n: BNode | null, out: number[] = []): number[] {
  if (!n) return out;
  inorderKeys(n.left, out);
  out.push(n.key);
  inorderKeys(n.right, out);
  return out;
}

export function size(n: BNode | null): number {
  return n ? 1 + size(n.left) + size(n.right) : 0;
}

export function heightOf(n: BNode | null): number {
  return n ? 1 + Math.max(heightOf(n.left), heightOf(n.right)) : 0;
}

/**
 * Wraps an operation's frames with a beginner-friendly intro (the goal / the rule
 * being applied) and a summary frame (what happened and what it cost).
 */
export function bookend<M>(r: OpResult<M>, intro: string, summary: string): OpResult<M> {
  const first = r.frames[0];
  const last = r.frames[r.frames.length - 1];
  if (!first || !last) return r;
  return {
    ...r,
    frames: [
      {
        state: first.state,
        note: intro,
        line: 0,
        vars: {},
        // keeps the call panel in place from the first step of a recursive run
        calls: first.calls && { nodes: [], size: 0, stack: [] },
      },
      ...r.frames,
      { state: last.state, note: summary, line: last.line, vars: last.vars, calls: last.calls },
    ],
  };
}

/** Frame recorder bound to a "draw current state" function. */
export class Tracer {
  readonly rec = new FrameRecorder<TreeState>();

  constructor(
    private readonly draw: (marks: Marks, rows?: readonly CellRow[]) => TreeState,
    /** Recursive operations: every frame also carries the call stack. */
    private readonly calls?: CallTracker,
  ) {}

  snap(
    note: string,
    line: number,
    marks: Marks = new Map(),
    vars: Record<string, VarValue> = {},
    rows?: readonly CellRow[],
  ): void {
    this.rec.add({
      state: this.draw(marks, rows),
      note,
      line,
      vars,
      calls: this.calls?.snapshot(),
    });
  }

  frames(): Frame<TreeState>[] {
    return this.rec.frames();
  }
}
