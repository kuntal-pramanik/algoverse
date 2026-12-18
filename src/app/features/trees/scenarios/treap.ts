import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { parseInts, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { Scene, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { RotNode, RotatingTree } from './rotating-tree';

const MAX_KEYS = 20;

export class TreapMachine implements Machine {
  readonly tree = new RotatingTree();
  private readonly rand = seededRandom(8);
  private readonly used = new Set<number>();

  view(): Scene {
    return {
      chips: [
        { label: 'keys', value: this.tree.size },
        { label: 'height', value: this.tree.height() },
      ],
      panels: [this.tree.panel('treap (p = random priority)', (n) => `p ${n.priority}`)],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    const t = new SceneTracer(() => this.view());
    const marks = this.tree.marks;
    if (id === 'insert') {
      const keys = parseInts(text, { what: 'keys', maxCount: 12, lo: 0, hi: 999 });
      marks.clear();
      t.snap(
        'Insert: every key gets a random priority. Keys stay in search-tree order, priorities in heap order (parent ≥ child). Random priorities give the tree the shape of a random insertion order, so it stays shallow.',
        0,
      );
      for (const k of keys) this.insert(t, k);
      marks.clear();
      return t.finish(
        `${plural(this.tree.size, 'key')} in a tree of height ${this.tree.height()} – both orders hold everywhere.`,
        4,
        { keys: this.tree.size, height: this.tree.height() },
      );
    }
    const key = parseOneInt(text, 'the key', 0, 999);
    marks.clear();
    const { node, path } = this.tree.find(key);
    path.forEach((n) => marks.set(n.key, 'path'));
    if (node) marks.set(key, 'found');
    t.snap(
      `${id === 'delete' ? 'Delete' : 'Search'} ${key}: compare and go left or right, as in any search tree. Path: ${path.map((n) => n.key).join(' → ') || 'empty tree'}.`,
      0,
      { key, steps: path.length },
    );
    if (!node) return t.finish(`${key} is not in the treap.`, 1, { found: false });
    if (id === 'search')
      return t.finish(`Found ${key} after ${plural(path.length, 'comparison')}.`, 2, {
        found: true,
      });
    while (node.left || node.right) {
      const up: RotNode =
        !node.right || (node.left && node.left.priority > node.right.priority)
          ? node.left!
          : node.right;
      this.tree.rotateUp(up);
      marks.clear();
      marks.set(key, 'removed');
      marks.set(up.key, 'swap');
      t.snap(
        `${key} still has children: rotate up the child with the higher priority (${up.key}, p ${up.priority}), so ${key} sinks one level and the heap order stays intact.`,
        2,
        { key, rotated: up.key },
      );
    }
    marks.clear();
    marks.set(key, 'removed');
    t.snap(`${key} is a leaf now – simply cut it off.`, 3);
    this.tree.replaceChild(node.parent, node, null);
    this.tree.size--;
    marks.clear();
    return t.finish(`${key} is gone; both orders still hold.`, 3, { keys: this.tree.size });
  }

  private insert(t: SceneTracer, key: number): void {
    const marks = this.tree.marks;
    marks.clear();
    const { node, last, path } = this.tree.find(key);
    if (node) {
      marks.set(key, 'compare');
      t.snap(`${key} is already in the treap – skip it.`, 1);
      return;
    }
    if (this.tree.size >= MAX_KEYS) {
      t.snap(`The drawing is full (${MAX_KEYS} keys). Delete a key before adding ${key}.`, 1);
      return;
    }
    let priority = randomInt(this.rand, 1, 999);
    while (this.used.has(priority)) priority = randomInt(this.rand, 1, 999);
    this.used.add(priority);
    const x = this.tree.attach(key, last, priority);
    path.forEach((n) => marks.set(n.key, 'path'));
    marks.set(key, 'new');
    t.snap(
      `${key} draws priority ${priority} and is attached as a leaf${last ? ` under ${last.key}` : ' – it is the root'}.`,
      1,
      { key, priority },
    );
    while (x.parent && x.parent.priority < priority) {
      const p = x.parent;
      this.tree.rotateUp(x);
      marks.clear();
      marks.set(key, 'new');
      marks.set(p.key, 'swap');
      t.snap(
        `Priority ${priority} > ${p.priority} of its parent ${p.key}: the heap order is broken, so rotate ${key} above ${p.key}.`,
        3,
        { key, parent: p.key },
      );
    }
  }
}

export const TREAP: StructureScenario = {
  kind: 'structure',
  topicId: 'treap',
  legend: [
    { state: 'path', label: 'Search path' },
    { state: 'new', label: 'Inserted' },
    { state: 'swap', label: 'Rotated' },
    { state: 'found', label: 'Found' },
    { state: 'removed', label: 'Being removed' },
  ],
  fields: [],
  ops: [
    { id: 'insert', label: 'Insert', needsValue: true },
    { id: 'search', label: 'Search', needsValue: true, read: true },
    { id: 'delete', label: 'Delete', needsValue: true },
  ],
  valueLabel: 'Key (insert accepts several)',
  valuePlaceholder: '17',
  code: {
    insert: [
      'insert(key):',
      '  attach key as a leaf, as in a BST',
      '  priority[key] ← random()',
      '  while priority[parent] < priority[key]: rotate key up',
      'keys: BST order · priorities: max-heap order',
    ],
    search: ['walk left / right like in a BST', 'fell off the tree: not found', 'found'],
    delete: [
      'find the node',
      'not there: stop',
      'while it has a child: rotate the higher-priority child up',
      'cut the leaf off',
    ],
  },
  initial: [['insert', '10, 20, 30, 40, 50, 60, 70']],
  randomValue: (rand) => String(randomInt(rand, 1, 99)),
  create: () => new TreapMachine(),
};
