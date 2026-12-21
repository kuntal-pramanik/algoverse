import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, graphPanel, plural, treePanel } from '../../../ui/scene-view/scene';

/** Order 4: at most 3 keys per node; leaves hold at least 2, inner nodes at least 1. */
const MAX = 3;
const MIN_LEAF = 2;
const LIMIT = 30;

interface BpNode {
  readonly id: number;
  keys: number[];
  /** Empty for leaves. */
  kids: BpNode[];
  next: BpNode | null;
}

const text = (n: BpNode) => n.keys.join(' · ') || '∅';

export class BPlusMachine implements Machine {
  private seq = 0;
  private root: BpNode = this.node([]);
  private marks = new Map<number, VisualState>();

  private node(keys: number[], kids: BpNode[] = []): BpNode {
    return { id: this.seq++, keys, kids, next: null };
  }

  /** Keys read along the linked leaves, left to right. */
  keys(): number[] {
    let n: BpNode | null = this.root;
    while (n.kids.length) n = n.kids[0];
    const out: number[] = [];
    for (; n; n = n.next) out.push(...n.keys);
    return out;
  }

  /** Throws when a structural rule is broken (used by the specs). */
  check(): void {
    const depths = new Set<number>();
    const walk = (n: BpNode, d: number, lo: number, hi: number): void => {
      if (n.keys.length > MAX) throw new Error('overfull');
      if (n !== this.root && n.keys.length < (n.kids.length ? 1 : MIN_LEAF))
        throw new Error('underfull');
      if (n.keys.some((k, i) => k < lo || k >= hi || (i > 0 && n.keys[i - 1] >= k)))
        throw new Error('order');
      if (!n.kids.length) depths.add(d);
      else if (n.kids.length !== n.keys.length + 1) throw new Error('children');
      n.kids.forEach((c, i) => walk(c, d + 1, n.keys[i - 1] ?? lo, n.keys[i] ?? hi));
    };
    walk(this.root, 0, -Infinity, Infinity);
    if (depths.size !== 1) throw new Error('depth');
  }

  view(): Scene {
    const tree = treePanel(
      'B+ tree of order 4',
      this.root.keys.length ? this.root : null,
      (n) => n.kids,
      (n) => ({
        id: n.id,
        label: text(n),
        shape: 'rect' as const,
        width: Math.max(44, text(n).length * 8.2 + 18),
        state: this.marks.get(n.id) ?? 'default',
      }),
      { xGap: 122, yGap: 84, radius: 20 },
    );
    const links: { id: string; from: number; to: number; dashed: boolean }[] = [];
    let n: BpNode | null = this.root;
    while (n.kids.length) n = n.kids[0];
    for (; n?.next; n = n.next)
      links.push({ id: `next${n.id}`, from: n.id, to: n.next.id, dashed: true });
    const count = this.keys().length;
    return {
      chips: [
        { label: 'keys', value: count },
        { label: 'leaf links', value: links.length },
      ],
      panels: [graphPanel(tree.label, tree.nodes, [...tree.edges, ...links], 20)],
    };
  }

  op(id: string, value: string): Frame<Scene>[] {
    const t = new SceneTracer(() => this.view());
    if (id === 'insert') {
      const keys = parseInts(value, { what: 'keys', maxCount: 15, lo: 0, hi: 999 });
      this.marks.clear();
      t.snap(
        'Insert: all data lives in the leaves; the inner nodes only hold signposts. A leaf that gets 4 keys splits in two and sends a copy of its middle key up.',
        0,
      );
      for (const k of keys) this.insert(t, k);
      this.marks.clear();
      return t.finish(
        `The tree holds ${plural(this.keys().length, 'key')}. All leaves are on the same level and linked left to right.`,
        5,
        { keys: this.keys().length },
      );
    }
    if (id === 'range') return this.range(t, value);
    const key = parseOneInt(value, 'the key', 0, 999);
    this.marks.clear();
    t.snap(
      `${id === 'delete' ? 'Delete' : 'Search'} ${key}: follow the signposts from the root. Even if an inner node shows ${key}, the real record is in a leaf.`,
      0,
      { key },
    );
    const { leaf, path } = this.descend(t, key);
    if (!leaf.keys.includes(key))
      return t.finish(`The leaf ${text(leaf)} does not contain ${key}: it is not in the tree.`, 2, {
        found: false,
      });
    this.marks.set(leaf.id, 'found');
    if (id === 'search')
      return t.finish(
        `Found ${key} in the leaf ${text(leaf)} after ${plural(path.length, 'node')}.`,
        2,
        {
          found: true,
        },
      );
    leaf.keys = leaf.keys.filter((k) => k !== key);
    this.marks.set(leaf.id, 'removed');
    t.snap(
      `Remove ${key} from the leaf. Signposts may keep the number ${key}: they only tell where to go.`,
      2,
      { left: leaf.keys.length },
    );
    this.rebalance(t, path);
    this.marks.clear();
    return t.finish(`${key} is gone and every node is at least half full again.`, 5, {
      keys: this.keys().length,
    });
  }

  private descend(t: SceneTracer, key: number): { leaf: BpNode; path: BpNode[] } {
    const path: BpNode[] = [this.root];
    let n = this.root;
    this.marks.set(n.id, 'path');
    while (n.kids.length) {
      const i = n.keys.filter((k) => k <= key).length;
      const inner = n;
      n = n.kids[i];
      path.push(n);
      this.marks.set(n.id, 'path');
      const where =
        i === 0
          ? `${key} < ${inner.keys[0]}`
          : i === inner.keys.length
            ? `${key} ≥ ${inner.keys[i - 1]}`
            : `${inner.keys[i - 1]} ≤ ${key} < ${inner.keys[i]}`;
      t.snap(`At ${text(inner)}: ${where}, so take child ${i + 1}.`, 1, { key, child: i + 1 });
    }
    return { leaf: n, path };
  }

  private insert(t: SceneTracer, key: number): void {
    this.marks.clear();
    if (this.keys().length >= LIMIT) {
      t.snap(`The drawing is full (${LIMIT} keys). Delete a key before adding ${key}.`, 0);
      return;
    }
    const { leaf, path } = this.descend(t, key);
    if (leaf.keys.includes(key)) {
      t.snap(`${key} is already stored – skip it.`, 2);
      return;
    }
    leaf.keys = [...leaf.keys, key].sort((a, b) => a - b);
    this.marks.set(leaf.id, 'new');
    t.snap(`Put ${key} into its leaf: ${text(leaf)}.`, 2, {
      key,
      'keys in leaf': leaf.keys.length,
    });
    for (let i = path.length - 1; i >= 0 && path[i].keys.length > MAX; i--) {
      const n = path[i];
      const isLeaf = !n.kids.length;
      const half = 2;
      const up = n.keys[half];
      const right = this.node(n.keys.slice(isLeaf ? half : half + 1), n.kids.slice(half + 1));
      n.keys = n.keys.slice(0, half);
      n.kids = n.kids.slice(0, half + 1);
      if (isLeaf) {
        right.next = n.next;
        n.next = right;
      }
      if (i === 0) this.root = this.node([up], [n, right]);
      else {
        const p = path[i - 1];
        const at = p.kids.indexOf(n);
        p.keys = [...p.keys.slice(0, at), up, ...p.keys.slice(at)];
        p.kids = [...p.kids.slice(0, at + 1), right, ...p.kids.slice(at + 1)];
      }
      this.marks.clear();
      this.marks.set(n.id, 'swap');
      this.marks.set(right.id, 'swap');
      t.snap(
        isLeaf
          ? `4 keys are too many: split the leaf into ${text(n)} and ${text(right)}. A copy of ${up} goes up as signpost; the key itself stays in the leaf.`
          : `The inner node is too full as well: split it. Its middle signpost ${up} moves up (no copy needed, it is not data).`,
        isLeaf ? 3 : 4,
        { up },
      );
    }
  }

  private rebalance(t: SceneTracer, path: BpNode[]): void {
    for (let i = path.length - 1; i > 0; i--) {
      const n = path[i];
      const p = path[i - 1];
      const leaf = !n.kids.length;
      const min = leaf ? MIN_LEAF : 1;
      if (n.keys.length >= min) return;
      const at = p.kids.indexOf(n);
      const left = p.kids[at - 1] as BpNode | undefined;
      const right = p.kids[at + 1] as BpNode | undefined;
      const donor =
        left && left.keys.length > min ? left : right && right.keys.length > min ? right : null;
      this.marks.clear();
      if (donor) {
        const fromLeft = donor === left;
        const s = fromLeft ? at - 1 : at;
        if (leaf) {
          const k = fromLeft ? donor.keys.pop()! : donor.keys.shift()!;
          n.keys = fromLeft ? [k, ...n.keys] : [...n.keys, k];
          p.keys[s] = fromLeft ? k : donor.keys[0];
        } else {
          n.keys = fromLeft ? [p.keys[s], ...n.keys] : [...n.keys, p.keys[s]];
          p.keys[s] = fromLeft ? donor.keys.pop()! : donor.keys.shift()!;
          const kid = fromLeft ? donor.kids.pop()! : donor.kids.shift()!;
          n.kids = fromLeft ? [kid, ...n.kids] : [...n.kids, kid];
        }
        this.marks.set(n.id, 'swap');
        this.marks.set(donor.id, 'swap');
        this.marks.set(p.id, 'active');
        t.snap(
          `The node is too empty. Its neighbour can spare one: move it over and update the signpost to ${p.keys[s]}.`,
          3,
        );
        return;
      }
      const a = left ?? n;
      const b = left ? n : right!;
      const s = p.kids.indexOf(a);
      a.keys = leaf ? [...a.keys, ...b.keys] : [...a.keys, p.keys[s], ...b.keys];
      a.kids = [...a.kids, ...b.kids];
      if (leaf) a.next = b.next;
      p.keys.splice(s, 1);
      p.kids.splice(s + 1, 1);
      this.marks.set(a.id, 'swap');
      t.snap(
        `The node is too empty and no neighbour can spare a key: merge two nodes into ${text(a)} and drop the signpost between them.`,
        4,
      );
    }
    if (!this.root.keys.length && this.root.kids.length) {
      this.root = this.root.kids[0];
      this.marks.clear();
      t.snap(
        'The root has a single child left, so that child becomes the root: one level less.',
        4,
      );
    }
  }

  private range(t: SceneTracer, value: string): Frame<Scene>[] {
    const m = /^(\d{1,3})\s*-\s*(\d{1,3})$/.exec(value.trim());
    if (!m || Number(m[1]) > Number(m[2]))
      throw new InputError('For a range type low-high, e.g. 10-40.');
    const [lo, hi] = [Number(m[1]), Number(m[2])];
    this.marks.clear();
    t.snap(
      `Range ${lo} to ${hi}: go down once to the leaf where ${lo} belongs, then just follow the links between the leaves.`,
      0,
      { lo, hi },
    );
    const out: number[] = [];
    let leaf: BpNode | null = this.descend(t, lo).leaf;
    while (leaf) {
      const hit: number[] = leaf.keys.filter((k) => k >= lo && k <= hi);
      out.push(...hit);
      this.marks.set(leaf.id, hit.length ? 'found' : 'compare');
      const stop: boolean = leaf.keys.some((k) => k > hi) || !leaf.next;
      t.snap(
        `Leaf ${text(leaf)}: ${hit.length ? `take ${hit.join(', ')}` : 'nothing in range'}. ${stop ? 'The end of the range is reached.' : 'Follow the link to the next leaf.'}`,
        2,
        { collected: out.length },
      );
      if (stop) break;
      leaf = leaf.next;
    }
    return t.finish(
      `${plural(out.length, 'key')} in range: ${out.join(', ') || 'none'}. No climbing back up the tree – this is why databases prefer B+ trees.`,
      3,
      { result: out.join(' ') },
    );
  }
}

export const B_PLUS_TREE: StructureScenario = {
  kind: 'structure',
  topicId: 'b-plus-tree',
  legend: [
    { state: 'path', label: 'Path from the root' },
    { state: 'new', label: 'Key added' },
    { state: 'swap', label: 'Split, merged or refilled' },
    { state: 'found', label: 'Found / in range' },
    { state: 'removed', label: 'Key removed' },
  ],
  fields: [],
  help: 'Dashed lines are the links between neighbouring leaves.',
  ops: [
    { id: 'insert', label: 'Insert', needsValue: true },
    { id: 'search', label: 'Search', needsValue: true, read: true },
    { id: 'range', label: 'Range', needsValue: true, read: true },
    { id: 'delete', label: 'Delete', needsValue: true },
  ],
  valueLabel: 'Key(s), or low-high for a range',
  valuePlaceholder: '17 or 10-40',
  code: {
    insert: [
      'follow the signposts to the leaf',
      '  child i covers keys[i − 1] ≤ key < keys[i]',
      'add the key to the leaf',
      'leaf has 4 keys: split; copy the middle key up',
      'inner node has 4 keys: split; move the middle key up',
      'root split → the tree grows one level',
    ],
    search: [
      'start at the root',
      '  child i covers keys[i − 1] ≤ key < keys[i]',
      'look inside the leaf',
    ],
    range: [
      'find the leaf of "low"',
      '  child i covers keys[i − 1] ≤ key < keys[i]',
      'take its keys ≤ high; follow leaf.next',
      'stop at the first key > high',
    ],
    delete: [
      'follow the signposts to the leaf',
      '  child i covers keys[i − 1] ≤ key < keys[i]',
      'remove the key from the leaf',
      'too empty: borrow from a neighbour that has more',
      'else: merge with a neighbour, repeat one level up',
      'done',
    ],
  },
  initial: [
    ['insert', '5, 12, 20, 28, 35, 41, 50, 63, 70'],
    ['range', '12-50'],
  ],
  randomValue: (rand) => String(randomInt(rand, 1, 99)),
  create: () => new BPlusMachine(),
};
