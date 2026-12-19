import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { Scene, SceneTracer, cellsPanel, graphPanel, plural } from '../../../ui/scene-view/scene';

/** Versions kept on screen (version 0 included). */
const MAX_VERSIONS = 8;
const LEAF_GAP = 66;
const COPY_DX = 12;
const COPY_DY = 17;

interface PNode {
  readonly id: number;
  readonly l: number;
  readonly r: number;
  readonly sum: number;
  readonly left: PNode | null;
  readonly right: PNode | null;
  /** Version that created the node. */
  readonly version: number;
}

/** Segment tree of sums where an update copies one path and shares everything else. */
export class PersistentSegMachine implements Machine {
  private readonly n: number;
  private readonly roots: PNode[] = [];
  private readonly all: PNode[] = [];
  private nextId = 0;
  private marks = new Map<number, VisualState>();
  private edgeMarks = new Map<string, VisualState>();
  private shown = 0;
  private visited = 0;

  constructor(values: readonly number[]) {
    this.n = values.length;
    const build = (l: number, r: number): PNode => {
      if (l === r) return this.make(l, r, values[l], null, null, 0);
      const m = (l + r) >> 1;
      const left = build(l, m);
      const right = build(m + 1, r);
      return this.make(l, r, left.sum + right.sum, left, right, 0);
    };
    this.roots.push(build(0, this.n - 1));
  }

  get versions(): number {
    return this.roots.length;
  }

  /** The array as version `v` sees it. */
  values(v: number): number[] {
    const out: number[] = [];
    const walk = (x: PNode) => {
      if (!x.left) out.push(x.sum);
      else {
        walk(x.left);
        walk(x.right!);
      }
    };
    walk(this.roots[v]);
    return out;
  }

  /** Nodes in memory, for checks. */
  get size(): number {
    return this.all.length;
  }

  private make(
    l: number,
    r: number,
    sum: number,
    left: PNode | null,
    right: PNode | null,
    version: number,
  ): PNode {
    const node = { id: this.nextId++, l, r, sum, left, right, version };
    this.all.push(node);
    return node;
  }

  view(): Scene {
    // copies of the same range sit slightly below and right of each other
    const copies = new Map<string, number>();
    const index = new Map<number, number>();
    for (const x of this.all) {
      const key = `${x.l}-${x.r}`;
      const c = copies.get(key) ?? 0;
      index.set(x.id, c);
      copies.set(key, c + 1);
    }
    const most = Math.max(...copies.values()) - 1;
    const rowH = 76 + most * COPY_DY;
    // every version has the same ranges, so version 0 tells the depth of each range
    const depth = new Map<string, number>();
    const setDepth = (x: PNode, d: number) => {
      depth.set(`${x.l}-${x.r}`, d);
      if (x.left) setDepth(x.left, d + 1);
      if (x.right) setDepth(x.right, d + 1);
    };
    setDepth(this.roots[0], 0);
    const nodes: GraphNodeDatum[] = this.all.map((x) => {
      const c = index.get(x.id)!;
      const d = depth.get(`${x.l}-${x.r}`)!;
      return {
        id: x.id,
        x: 40 + ((x.l + x.r) / 2) * LEAF_GAP + c * COPY_DX,
        y: 36 + d * rowH + c * COPY_DY,
        label: String(x.sum),
        sub: x.l === x.r ? `[${x.l}]` : `${x.l}–${x.r}`,
        badge: this.roots.includes(x) ? `v${this.roots.indexOf(x)}` : undefined,
        state: this.marks.get(x.id) ?? (x.version === this.shown ? 'default' : 'muted'),
      };
    });
    const edges: GraphEdgeDatum[] = this.all.flatMap((x) =>
      [x.left, x.right]
        .filter((c): c is PNode => c !== null)
        .map((c) => {
          const id = `${x.id}>${c.id}`;
          return { id, from: x.id, to: c.id, directed: true, state: this.edgeMarks.get(id) };
        }),
    );
    return {
      chips: [
        { label: 'versions', value: this.roots.length },
        { label: 'nodes stored', value: this.all.length },
        { label: 'full copies would need', value: this.roots.length * (2 * this.n - 1) },
        { label: 'nodes visited', value: this.visited },
      ],
      panels: [
        graphPanel('all versions (badge = root of version)', nodes, edges, 16),
        cellsPanel(`array as version ${this.shown} sees it`, this.values(this.shown)),
      ],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    this.marks = new Map();
    this.edgeMarks = new Map();
    this.visited = 0;
    return id === 'update' ? this.update(text) : this.query(text);
  }

  private version(text: string | undefined): number {
    if (text === undefined) return this.roots.length - 1;
    const v = Number(text);
    if (v >= this.roots.length)
      throw new InputError(
        `There is no version ${v} yet: the versions are 0 to ${this.roots.length - 1}.`,
      );
    return v;
  }

  private update(text: string): Frame<Scene>[] {
    const m = /^(?:v?(\d{1,2})\s*:\s*)?(\d{1,2})\s*=\s*(-?\d{1,2})$/i.exec(text.trim());
    if (!m)
      throw new InputError(
        'Write index=value, e.g. 2=7, or start from an older version with v0: 2=7.',
      );
    const base = this.version(m[1]);
    const [i, value] = [Number(m[2]), Number(m[3])];
    if (i >= this.n) throw new InputError(`Use an index from 0 to ${this.n - 1}.`);
    if (this.roots.length >= MAX_VERSIONS)
      throw new InputError(
        `The drawing holds ${MAX_VERSIONS} versions – press Clear to start again.`,
      );
    const v = this.roots.length;
    const before = this.values(base)[i];
    this.shown = base;
    const t = new SceneTracer(() => this.view());
    t.snap(
      `Update a[${i}] = ${value} (was ${before}) starting from version ${base}. Instead of changing nodes – which would destroy version ${base} – copy only the nodes on the path from the root down to leaf ${i}. Every node beside the path is shared with version ${base}, unchanged.`,
      0,
      { version: base, i, value },
    );
    let copied = 0;
    const copy = (x: PNode): PNode => {
      this.visited++;
      copied++;
      if (x.l === x.r) {
        const leaf = this.make(x.l, x.r, value, null, null, v);
        this.marks.set(leaf.id, 'new');
        this.marks.set(x.id, 'removed');
        t.snap(
          `Leaf [${i}]: make a new leaf holding ${value}. The old leaf (${x.sum}) stays – version ${base} still points to it.`,
          2,
          { leaf: i, old: x.sum, new: value },
        );
        this.marks.set(x.id, 'muted');
        return leaf;
      }
      const mid = (x.l + x.r) >> 1;
      const goLeft = i <= mid;
      const shared = goLeft ? x.right! : x.left!;
      this.marks.set(x.id, 'active');
      this.marks.set(shared.id, 'compare');
      t.snap(
        `Node ${x.l}–${x.r}: index ${i} is in the ${goLeft ? 'left' : 'right'} half (${goLeft ? `${x.l}–${mid}` : `${mid + 1}–${x.r}`}). Copy this node; its ${goLeft ? 'right' : 'left'} child ${shared.l}–${shared.r} is not touched, so the copy will simply point to it.`,
        1,
        { node: `${x.l}–${x.r}`, shared: `${shared.l}–${shared.r}` },
      );
      const child = copy(goLeft ? x.left! : x.right!);
      const [left, right] = goLeft ? [child, shared] : [shared, child];
      const node = this.make(x.l, x.r, left.sum + right.sum, left, right, v);
      this.marks.set(x.id, 'muted');
      this.marks.set(node.id, 'new');
      this.edgeMarks.set(`${node.id}>${shared.id}`, 'compare');
      this.edgeMarks.set(`${node.id}>${child.id}`, 'new');
      t.snap(
        `New node ${x.l}–${x.r}: sum = ${left.sum} + ${right.sum} = ${node.sum}, pointing to the new ${child.l === child.r ? `leaf [${child.l}]` : `node ${child.l}–${child.r}`} and the shared ${shared.l === shared.r ? `leaf [${shared.l}]` : `node ${shared.l}–${shared.r}`}.`,
        3,
        { node: `${x.l}–${x.r}`, sum: node.sum },
      );
      return node;
    };
    const root = copy(this.roots[base]);
    this.roots.push(root);
    this.shown = v;
    for (const [k, s] of this.marks) if (s !== 'new') this.marks.delete(k);
    return t.finish(
      `Version ${v} is ready: ${plural(copied, 'new node')}, all the others shared. Version ${base} still answers with a[${i}] = ${before}; version ${v} sees ${value}. Each update costs O(log n) time and memory – ${this.all.length} nodes in total instead of ${this.roots.length * (2 * this.n - 1)} for ${this.roots.length} full copies.`,
      4,
      { version: v, 'new nodes': copied, nodes: this.all.length },
    );
  }

  private query(text: string): Frame<Scene>[] {
    const m = /^(?:v?(\d{1,2})\s*:\s*)?(\d{1,2})\s*-\s*(\d{1,2})$/i.exec(text.trim());
    if (!m) throw new InputError('Write a range, e.g. 1-4, or ask an older version with v0: 1-4.');
    const ver = this.version(m[1]);
    const [l, r] = [Number(m[2]), Number(m[3])];
    if (l > r || r >= this.n) throw new InputError(`Use a range inside 0-${this.n - 1}.`);
    this.shown = ver;
    const t = new SceneTracer(() => this.view());
    t.snap(
      `Sum of ${l}–${r} in version ${ver}: start at the root of version ${ver} and search exactly like in a normal segment tree. It does not matter that some nodes are shared with other versions – they never change.`,
      0,
      { version: ver, l, r },
    );
    const walk = (x: PNode): number => {
      this.visited++;
      if (r < x.l || x.r < l) {
        this.marks.set(x.id, 'muted');
        t.snap(`${x.l}–${x.r} lies outside ${l}–${r}: it adds 0.`, 1);
        return 0;
      }
      if (l <= x.l && x.r <= r) {
        this.marks.set(x.id, 'found');
        t.snap(
          `${x.l}–${x.r} lies completely inside: take its sum ${x.sum}${x.version !== ver ? ` (a node made by version ${x.version}, shared)` : ''}.`,
          2,
          { node: `${x.l}–${x.r}`, sum: x.sum },
        );
        return x.sum;
      }
      this.marks.set(x.id, 'active');
      t.snap(`${x.l}–${x.r} is only partly inside: ask both children.`, 3);
      const s = walk(x.left!) + walk(x.right!);
      this.marks.set(x.id, 'visited');
      return s;
    };
    const sum = walk(this.roots[ver]);
    return t.finish(
      `In version ${ver} the sum of ${l}–${r} is ${sum}, found after visiting ${plural(this.visited, 'node')}. Any old version can be asked at any time, at the same O(log n) cost.`,
      4,
      { result: sum, version: ver, visited: this.visited },
    );
  }
}

export const PERSISTENT_SEGMENT_TREE: StructureScenario = {
  kind: 'structure',
  topicId: 'persistent-segment-tree',
  legend: [
    { state: 'active', label: 'On the path / partly inside' },
    { state: 'new', label: 'New node of this version' },
    { state: 'compare', label: 'Shared, not copied' },
    { state: 'found', label: 'Completely inside' },
    { state: 'muted', label: 'Other versions / outside' },
  ],
  fields: [
    {
      id: 'values',
      label: 'Array of version 0 (2–8 numbers)',
      kind: 'text',
      default: '3, 1, 4, 1, 5, 9, 2, 6',
    },
  ],
  ops: [
    { id: 'update', label: 'Update (new version)', needsValue: true },
    { id: 'sum', label: 'Sum in a version', needsValue: true, read: true },
  ],
  valueLabel: 'index=value or range, with an optional version',
  valuePlaceholder: '2=7  ·  v0: 5=0  ·  v1: 1-4',
  help: 'Update makes a new version from the newest one; write v0: 2=7 to start from an older one instead. Sum reads the newest version, or the one you name: v1: 1-4.',
  code: {
    update: [
      'update(node, i, x) in version v → new version:',
      '  copy the node; recurse into the half containing i',
      '  leaf: a new leaf holding x (the old one stays)',
      '  new node: other child shared, sum = left.sum + right.sum',
      'root of the new version = the copied root',
    ],
    sum: [
      'sum(root of version v, l, r):',
      '  node outside l…r: 0',
      '  node inside: its sum',
      '  otherwise: sum of both children',
      'answer',
    ],
  },
  initial: [
    ['update', '2=7'],
    ['update', 'v0: 5=0'],
    ['sum', 'v1: 1-4'],
  ],
  randomValue: (rand) => `${randomInt(rand, 0, 8)}=${randomInt(rand, -9, 30)}`,
  create: (v) =>
    new PersistentSegMachine(
      parseInts(v['values'], { what: 'numbers', minCount: 2, maxCount: 8, lo: -99, hi: 99 }),
    ),
};
