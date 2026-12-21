import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { InputError, parseInts } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { Scene, SceneTracer, graphPanel, plural } from '../../../ui/scene-view/scene';

const MAX_KEYS = 20;
const X_GAP = 46;

export type HeapKind = 'fib' | 'pairing';

interface HNode {
  readonly id: number;
  key: number;
  /** Pairing heap: leftmost child first. */
  children: HNode[];
  parent: HNode | null;
  /** Fibonacci heap: lost a child since it became a child itself. */
  mark: boolean;
}

/** Fibonacci heap (root list, lazy) or pairing heap (one tree), drawn as a forest. */
export class LazyHeapMachine implements Machine {
  /** Root list (a pairing heap has at most one root). */
  private roots: HNode[] = [];
  private readonly byKey = new Map<number, HNode>();
  private min: HNode | null = null;
  private nextId = 0;
  private marks = new Map<number, VisualState>();
  private links = 0;

  constructor(readonly kind: HeapKind) {}

  /** Stored keys, smallest first. */
  keys(): number[] {
    return [...this.byKey.keys()].sort((a, b) => a - b);
  }

  /** Throws when a parent is larger than a child or the pointers disagree. */
  check(): void {
    const walk = (x: HNode) => {
      for (const c of x.children) {
        if (c.parent !== x) throw new Error(`parent of ${c.key}`);
        if (c.key < x.key) throw new Error(`heap order ${x.key} > ${c.key}`);
        walk(c);
      }
    };
    for (const r of this.roots) {
      if (r.parent) throw new Error(`root ${r.key} has a parent`);
      walk(r);
    }
    if (this.kind === 'pairing' && this.roots.length > 1) throw new Error('pairing: two roots');
    const best = this.roots.length ? Math.min(...this.roots.map((r) => r.key)) : null;
    if ((this.top()?.key ?? null) !== best) throw new Error('min pointer');
  }

  private top(): HNode | null {
    return this.kind === 'fib' ? this.min : (this.roots[0] ?? null);
  }

  view(): Scene {
    const nodes: GraphNodeDatum[] = [];
    const edges: GraphEdgeDatum[] = [];
    let offset = 0;
    const top = this.top();
    for (const root of this.roots) {
      const at = layoutTree(
        root,
        (n) => n.children,
        (n) => n.id,
        { xGap: X_GAP, yGap: 72, pad: 0 },
      );
      const xs = [...at.values()].map((p) => p.x);
      const left = Math.min(...xs);
      const visit = (n: HNode) => {
        const p = at.get(n.id)!;
        nodes.push({
          id: n.id,
          x: 36 + offset + p.x - left,
          y: 40 + p.y,
          label: String(n.key),
          sub: this.kind === 'fib' ? (n.mark ? 'marked' : undefined) : undefined,
          badge: n === top ? 'min' : undefined,
          state: this.marks.get(n.id) ?? (n.mark ? 'pivot' : 'default'),
        });
        for (const c of n.children) {
          edges.push({ id: `${n.id}>${c.id}`, from: n.id, to: c.id });
          visit(c);
        }
      };
      visit(root);
      offset += Math.max(...xs) - left + X_GAP * 1.4;
    }
    if (this.kind === 'fib')
      for (let i = 1; i < this.roots.length; i++)
        edges.push({
          id: `r${this.roots[i - 1].id}~${this.roots[i].id}`,
          from: this.roots[i - 1].id,
          to: this.roots[i].id,
          dashed: true,
          state: 'muted',
        });
    const label =
      this.kind === 'fib'
        ? 'Fibonacci heap: root list (dashed) of trees'
        : 'pairing heap: one tree, leftmost child = newest';
    return {
      chips: [
        { label: 'keys', value: this.byKey.size },
        {
          label: this.kind === 'fib' ? 'trees in the root list' : 'trees',
          value: this.roots.length,
        },
        { label: 'min', value: top?.key ?? '–' },
        { label: 'links this operation', value: this.links },
      ],
      panels: [graphPanel(label, nodes, edges, 18)],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    this.marks = new Map();
    this.links = 0;
    if (id === 'insert') return this.insert(text);
    if (id === 'decrease') return this.decrease(text);
    return this.deleteMin();
  }

  /** The larger root becomes the (leftmost) child of the smaller one. */
  private link(a: HNode, b: HNode): HNode {
    const [small, big] = a.key <= b.key ? [a, b] : [b, a];
    big.parent = small;
    big.mark = false;
    small.children = this.kind === 'pairing' ? [big, ...small.children] : [...small.children, big];
    this.links++;
    return small;
  }

  private fixMin(): void {
    this.min = this.roots.reduce<HNode | null>((m, r) => (!m || r.key < m.key ? r : m), null);
  }

  private insert(text: string): Frame<Scene>[] {
    const keys = parseInts(text, { what: 'keys', maxCount: 14, lo: 0, hi: 999 });
    const t = new SceneTracer(() => this.view());
    t.snap(
      this.kind === 'fib'
        ? 'Insert into a Fibonacci heap: every new key becomes a one-node tree in the root list, and min is updated. No tidying at all – that is postponed to the next delete-min, which is why insert costs O(1).'
        : 'Insert into a pairing heap: meld the new one-node heap with the tree – the larger of the two roots becomes the leftmost child of the smaller. One comparison, O(1).',
      0,
      { keys: keys.length },
    );
    for (const k of keys) {
      if (this.byKey.has(k)) {
        t.snap(`${k} is already in the heap – keys must be different here, so skip it.`, 0);
        continue;
      }
      if (this.byKey.size >= MAX_KEYS) {
        t.snap(`The drawing is full (${MAX_KEYS} keys). Delete the minimum before adding ${k}.`, 0);
        continue;
      }
      const x: HNode = { id: this.nextId++, key: k, children: [], parent: null, mark: false };
      this.byKey.set(k, x);
      this.marks = new Map([[x.id, 'new']]);
      if (this.kind === 'fib') {
        const old = this.min;
        this.roots.push(x);
        if (!old || k < old.key) this.min = x;
        t.snap(
          `Insert ${k}: add it to the root list as a tree of its own. ${!old ? 'It is the only key, so it is the min.' : k < old.key ? `${k} < ${old.key}, so min now points to ${k}.` : `${k} ≥ ${old.key}: min stays ${old.key}.`}`,
          1,
          { key: k, min: this.min!.key, trees: this.roots.length },
        );
      } else {
        const old = this.roots[0];
        this.roots = [old ? this.link(old, x) : x];
        if (old) this.marks.set(this.roots[0].id, 'compare');
        t.snap(
          `Insert ${k}: ${!old ? 'the heap was empty, so it is the root.' : `meld with the root ${old.key}: ${k < old.key ? `${k} < ${old.key}, so ${k} becomes the root and ${old.key} its leftmost child` : `${k} ≥ ${old.key}, so ${k} becomes the leftmost child of ${old.key}`}.`}`,
          2,
          { key: k, root: this.roots[0].key },
        );
      }
    }
    this.marks = new Map();
    return t.finish(
      `${plural(this.byKey.size, 'key')} stored in ${plural(this.roots.length, 'tree')}; min = ${this.top()?.key ?? '–'}.`,
      3,
      { keys: this.byKey.size, trees: this.roots.length },
    );
  }

  private decrease(text: string): Frame<Scene>[] {
    const m = /^(\d{1,3})\s*(?:->|→|to|>|:|\s)\s*(\d{1,3})$/i.exec(text.trim());
    if (!m) throw new InputError('Write the key and its new smaller value, e.g. 46 15.');
    const [from, to] = [Number(m[1]), Number(m[2])];
    const x = this.byKey.get(from);
    if (!x) throw new InputError(`${from} is not in the heap.`);
    if (to >= from)
      throw new InputError(`Decrease-key needs a smaller value: ${to} is not below ${from}.`);
    if (this.byKey.has(to))
      throw new InputError(`${to} is already in the heap – pick another value.`);
    const t = new SceneTracer(() => this.view());
    this.byKey.delete(from);
    x.key = to;
    this.byKey.set(to, x);
    this.marks.set(x.id, 'active');
    const p = x.parent;
    if (!p || p.key <= to) {
      if (this.kind === 'fib') this.fixMin();
      t.snap(
        `Decrease ${from} to ${to}. ${!p ? `${to} is a root, so no parent can be larger` : `Its parent ${p.key} ≤ ${to}`}: the heap order still holds and nothing moves.`,
        1,
        { key: to, parent: p?.key ?? '–' },
      );
      return t.finish(`Done in O(1): ${from} is now ${to}; min = ${this.top()!.key}.`, 6, {
        min: this.top()!.key,
      });
    }
    this.marks.set(p.id, 'swap');
    t.snap(
      `Decrease ${from} to ${to}. Now ${to} < its parent ${p.key}: the heap order is broken. Instead of bubbling up, simply cut ${to} (with its subtree) off its parent.`,
      2,
      { key: to, parent: p.key },
    );
    const cut = (c: HNode) => {
      const parent = c.parent!;
      parent.children = parent.children.filter((y) => y !== c);
      c.parent = null;
      c.mark = false;
    };
    if (this.kind === 'pairing') {
      cut(x);
      const root = this.roots[0];
      this.marks.set(root.id, 'compare');
      this.roots = [this.link(root, x)];
      t.snap(
        `Meld the cut-off tree ${to} with the root ${root.key}: ${to < root.key ? `${to} < ${root.key}, so ${to} becomes the new root` : `${to} ≥ ${root.key}, so it hangs under ${root.key} as the leftmost child`}.`,
        3,
        { root: this.roots[0].key },
      );
      this.marks = new Map();
      return t.finish(
        `Done: one cut and one meld. The pairing heap does the real work later, in delete-min (decrease-key is O(log n) amortised or better).`,
        6,
        { min: this.roots[0].key, cuts: 1 },
      );
    }
    cut(x);
    this.roots.push(x);
    this.fixMin();
    this.marks.set(x.id, 'new');
    t.snap(
      `Move ${to} to the root list. ${this.min === x ? `${to} is the new min.` : `min stays ${this.min!.key}.`}`,
      4,
      { trees: this.roots.length, min: this.min!.key },
    );
    let cuts = 1;
    let q: HNode | null = p;
    while (q && q.parent) {
      if (!q.mark) {
        q.mark = true;
        this.marks.set(q.id, 'pivot');
        t.snap(
          `${q.key} has just lost its first child: mark it. A node may lose one child; if it loses a second one, it is cut as well – this keeps every tree bushy (a node of degree d has at least F(d+2) descendants, hence the name).`,
          5,
          { marked: q.key },
        );
        break;
      }
      const up: HNode = q.parent;
      cut(q);
      this.roots.push(q);
      cuts++;
      this.marks.set(q.id, 'new');
      t.snap(
        `${q.key} was already marked and has now lost a second child: cut it too and move it to the root list (unmarked). Continue with its parent ${up.key} – a cascading cut.`,
        4,
        { cut: q.key, next: up.key },
      );
      q = up;
    }
    this.fixMin();
    this.marks = new Map();
    return t.finish(
      `Done after ${plural(cuts, 'cut')}; ${plural(this.roots.length, 'tree')} in the root list, min = ${this.min!.key}. Cascading cuts are rare: each one was paid for by the earlier cut that marked the node, so decrease-key is O(1) amortised.`,
      6,
      { min: this.min!.key, cuts, trees: this.roots.length },
    );
  }

  private deleteMin(): Frame<Scene>[] {
    const top = this.top();
    if (!top) throw new InputError('The heap is empty – insert some keys first.');
    const t = new SceneTracer(() => this.view());
    this.marks.set(top.id, 'removed');
    t.snap(
      `Delete the minimum ${top.key}. ${this.kind === 'fib' ? 'Its children join the root list; then the postponed tidying happens.' : 'Its children become separate heaps that must be melded back into one.'}`,
      0,
      { min: top.key, children: top.children.length },
    );
    this.byKey.delete(top.key);
    const kids = top.children;
    for (const c of kids) {
      c.parent = null;
      c.mark = false;
    }
    if (this.kind === 'pairing') return this.pairUp(t, top.key, kids);
    this.roots = [...this.roots.filter((r) => r !== top), ...kids];
    this.min = null;
    this.marks = new Map(kids.map((c) => [c.id, 'new']));
    t.snap(
      `${top.key} is gone; ${kids.length ? `its ${plural(kids.length, 'child', 'children')} ${kids.map((c) => c.key).join(', ')} are now roots` : 'it had no children'}. The root list holds ${plural(this.roots.length, 'tree')}. Consolidate: link trees of equal degree (number of children) until all degrees differ.`,
      0,
      { trees: this.roots.length },
    );
    const table: (HNode | undefined)[] = [];
    for (const start of [...this.roots]) {
      let x = start;
      let d = x.children.length;
      while (table[d]) {
        const y = table[d]!;
        table[d] = undefined;
        this.marks = new Map([
          [x.id, 'compare'],
          [y.id, 'compare'],
        ]);
        const small = this.link(x, y);
        const big = small === x ? y : x;
        this.roots = this.roots.filter((r) => r !== big);
        this.marks.set(big.id, 'swap');
        this.marks.set(small.id, 'active');
        t.snap(
          `${x.key} and ${y.key} both have degree ${d}. ${big.key} > ${small.key}, so ${big.key} becomes a child of ${small.key}; ${small.key} now has degree ${d + 1}.`,
          1,
          { degree: d, link: `${big.key} under ${small.key}` },
        );
        x = small;
        d++;
      }
      table[d] = x;
    }
    this.fixMin();
    const next = this.top();
    this.marks = new Map(next ? [[next.id, 'found']] : []);
    return t.finish(
      `Removed ${top.key} after ${plural(this.links, 'link')}. ${next ? `${plural(this.roots.length, 'tree')} with different degrees remain; the new min is ${next.key}` : 'The heap is empty'}. The links pay for the cheap inserts before, so delete-min is O(log n) amortised.`,
      4,
      { min: top.key, links: this.links, trees: this.roots.length },
    );
  }

  private pairUp(t: SceneTracer, removed: number, kids: HNode[]): Frame<Scene>[] {
    this.roots = [...kids];
    this.marks = new Map(kids.map((c) => [c.id, 'new']));
    t.snap(
      kids.length
        ? `${removed} is gone; its ${plural(kids.length, 'child', 'children')} ${kids.map((c) => c.key).join(', ')} are separate heaps now. Two passes meld them back into one tree.`
        : `${removed} had no children: the heap is empty now.`,
      0,
      { heaps: kids.length },
    );
    const pairs: HNode[] = [];
    for (let i = 0; i < kids.length; i += 2) {
      const a = kids[i];
      const b = kids[i + 1];
      if (!b) {
        pairs.push(a);
        continue;
      }
      this.marks = new Map([
        [a.id, 'compare'],
        [b.id, 'compare'],
      ]);
      const small = this.link(a, b);
      this.roots = this.roots.filter((r) => r !== (small === a ? b : a));
      pairs.push(small);
      this.marks.set(small.id, 'active');
      t.snap(
        `Pass 1 (left to right): meld ${a.key} and ${b.key} – ${small.key} is smaller and stays on top.`,
        2,
        { pair: `${a.key}, ${b.key}`, top: small.key },
      );
    }
    let acc = pairs.at(-1);
    for (let i = pairs.length - 2; i >= 0; i--) {
      const a = pairs[i];
      this.marks = new Map([
        [a.id, 'compare'],
        [acc!.id, 'compare'],
      ]);
      const before = acc!.key;
      acc = this.link(a, acc!);
      this.roots = this.roots.filter((r) => r === acc);
      this.marks.set(acc.id, 'active');
      t.snap(
        `Pass 2 (right to left): meld ${a.key} into the result so far (${before}); ${acc.key} stays on top.`,
        3,
        { top: acc.key },
      );
    }
    this.roots = acc ? [acc] : [];
    this.marks = new Map(acc ? [[acc.id, 'found']] : []);
    return t.finish(
      `Removed ${removed} after ${plural(this.links, 'meld')}; ${acc ? `the new root is ${acc.key}` : 'the heap is empty'}. Pairing in two passes keeps the tree shallow enough for O(log n) amortised delete-min.`,
      4,
      { min: removed, links: this.links },
    );
  }
}

export const FIB_PAIRING_HEAP: StructureScenario = {
  kind: 'structure',
  topicId: 'fib-pairing-heap',
  legend: [
    { state: 'new', label: 'Inserted / new root' },
    { state: 'compare', label: 'Being linked' },
    { state: 'active', label: 'Changed key / winner' },
    { state: 'swap', label: 'Linked below / broken order' },
    { state: 'pivot', label: 'Marked (lost a child)' },
    { state: 'found', label: 'New minimum' },
  ],
  fields: [
    {
      id: 'kind',
      label: 'Heap',
      kind: 'choice',
      default: 'fib',
      options: [
        { id: 'fib', label: 'Fibonacci heap' },
        { id: 'pairing', label: 'Pairing heap' },
      ],
    },
  ],
  ops: [
    { id: 'insert', label: 'Insert', needsValue: true },
    { id: 'delete-min', label: 'Delete min' },
    { id: 'decrease', label: 'Decrease key', needsValue: true },
  ],
  valueLabel: 'Keys to insert, or key and new value',
  valuePlaceholder: '17  ·  46 15',
  help: 'Insert accepts several keys. Decrease key takes the key and its new, smaller value, e.g. 46 15. Keys must be different.',
  code: {
    insert: [
      'insert(k):',
      '  Fibonacci: add a one-node tree to the root list; min ← k if smaller',
      '  pairing: meld(root, k) – the larger root becomes the leftmost child',
      'no tidying now – that waits for delete-min',
    ],
    'delete-min': [
      'remove the minimum; its children become separate trees',
      '  Fibonacci: link roots of equal degree – the larger becomes a child',
      '  pairing pass 1, left to right: meld the trees in pairs',
      '  pairing pass 2, right to left: meld each pair into the result',
      'new minimum = the smallest root',
    ],
    decrease: [
      'key[x] ← k',
      '  no parent, or parent ≤ k: done',
      '  cut x with its subtree from its parent',
      '  pairing: meld it with the root',
      '  Fibonacci: move it to the root list; a marked parent is cut too (cascade)',
      '  Fibonacci: an unmarked parent gets marked',
      'update min',
    ],
  },
  initial: [
    ['insert', '23, 7, 21, 3, 18, 52, 38, 39, 41, 17, 30, 24, 26, 46'],
    ['delete-min', ''],
    ['decrease', '41 5'],
  ],
  randomValue: (rand) => String(randomInt(rand, 1, 99)),
  create: (v) => new LazyHeapMachine(v['kind'] === 'pairing' ? 'pairing' : 'fib'),
};
