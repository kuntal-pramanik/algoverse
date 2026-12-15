import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { parseInts, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { Scene, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { RotNode, RotatingTree } from './rotating-tree';

const MAX_KEYS = 20;

export class SplayMachine implements Machine {
  readonly tree = new RotatingTree();
  private rotations = 0;

  view(): Scene {
    return {
      chips: [
        { label: 'keys', value: this.tree.size },
        { label: 'height', value: this.tree.height() },
        { label: 'rotations', value: this.rotations },
      ],
      panels: [this.tree.panel('splay tree')],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    const t = new SceneTracer(() => this.view());
    const marks = this.tree.marks;
    if (id === 'insert') {
      const keys = parseInts(text, { what: 'keys', maxCount: 12, lo: 0, hi: 999 });
      marks.clear();
      this.rotations = 0;
      t.snap(
        'Insert: attach the key as in a plain search tree, then "splay" it – rotate it all the way up to the root. Keys used recently stay near the top.',
        0,
      );
      for (const k of keys) this.insert(t, k);
      marks.clear();
      return t.finish(
        `${plural(this.tree.size, 'key')} stored with ${plural(this.rotations, 'rotation')}. The last key used is at the root.`,
        4,
        { keys: this.tree.size },
      );
    }
    const key = parseOneInt(text, 'the key', 0, 999);
    marks.clear();
    this.rotations = 0;
    const { node, last, path } = this.tree.find(key);
    path.forEach((n) => marks.set(n.key, 'path'));
    t.snap(
      `${id === 'delete' ? 'Delete' : 'Search'} ${key}: walk down ${path.map((n) => n.key).join(' → ') || '(empty tree)'}.`,
      0,
      { key, steps: path.length },
    );
    if (last) {
      if (!node)
        t.snap(
          `${key} is not there, but the last node we touched (${last.key}) is splayed anyway – that pays for the long walk.`,
          1,
        );
      this.splay(t, last);
    }
    if (!node) return t.finish(`${key} is not in the tree.`, 1, { found: false });
    if (id === 'search')
      return t.finish(
        `Found ${key} in ${plural(path.length, 'step')}; it is now the root, so asking again costs one step.`,
        4,
        { found: true, steps: path.length },
      );
    return this.removeRoot(t, node);
  }

  private insert(t: SceneTracer, key: number): void {
    const marks = this.tree.marks;
    marks.clear();
    const { node, last, path } = this.tree.find(key);
    path.forEach((n) => marks.set(n.key, 'path'));
    if (!node && this.tree.size >= MAX_KEYS) {
      t.snap(`The drawing is full (${MAX_KEYS} keys). Delete a key before adding ${key}.`, 0);
      return;
    }
    const x = node ?? this.tree.attach(key, last);
    marks.set(key, 'new');
    t.snap(
      node
        ? `${key} is already there – just splay it to the root.`
        : `Attach ${key} as a leaf${last ? ` under ${last.key}` : ': it is the root'}.`,
      0,
      { key },
    );
    this.splay(t, x);
  }

  private splay(t: SceneTracer, x: RotNode): void {
    const marks = this.tree.marks;
    const rotate = (n: RotNode) => {
      this.tree.rotateUp(n);
      this.rotations++;
    };
    while (x.parent) {
      const p = x.parent;
      const g = p.parent;
      let note: string;
      let line: number;
      if (!g) {
        rotate(x);
        note = `Zig: ${p.key} is the root, so one rotation lifts ${x.key} above it.`;
        line = 1;
      } else if ((g.left === p) === (p.left === x)) {
        rotate(p);
        rotate(x);
        note = `Zig-zig: ${g.key}, ${p.key} and ${x.key} lie in a straight line. Rotate the parent ${p.key} first, then ${x.key} – this order roughly halves the depth of the whole path.`;
        line = 2;
      } else {
        rotate(x);
        rotate(x);
        note = `Zig-zag: ${g.key}, ${p.key} and ${x.key} form a bend. Rotate ${x.key} twice.`;
        line = 3;
      }
      marks.clear();
      marks.set(x.key, 'active');
      marks.set(p.key, 'swap');
      if (g) marks.set(g.key, 'swap');
      t.snap(note, line, { x: x.key, rotations: this.rotations });
    }
  }

  private removeRoot(t: SceneTracer, root: RotNode): Frame<Scene>[] {
    const { left, right } = root;
    const marks = this.tree.marks;
    marks.clear();
    marks.set(root.key, 'removed');
    t.snap(
      `${root.key} is at the root. Removing it leaves a left tree (smaller keys) and a right tree (larger keys).`,
      4,
    );
    this.tree.size--;
    if (!left) {
      this.tree.root = right;
      if (right) right.parent = null;
    } else {
      // only the left part is searched for its maximum; the right part is attached afterwards
      left.parent = null;
      this.tree.root = left;
      let max = left;
      while (max.right) max = max.right;
      while (max.parent) {
        this.tree.rotateUp(max);
        this.rotations++;
      }
      max.right = right;
      if (right) right.parent = max;
      marks.clear();
      marks.set(max.key, 'active');
      t.snap(
        `Splay the largest key of the left tree, ${max.key}, to its root. It has no right child, so the right tree fits there.`,
        5,
      );
    }
    marks.clear();
    return t.finish(`${root.key} is gone.`, 5, { keys: this.tree.size });
  }
}

const SPLAY = [
  'find the node (or its place), then splay(x):',
  '  zig: parent is the root → rotate x',
  '  zig-zig: same direction → rotate parent, then x',
  '  zig-zag: bend → rotate x twice',
  'until x is the root',
];

export const SPLAY_TREE: StructureScenario = {
  kind: 'structure',
  topicId: 'splay-tree',
  legend: [
    { state: 'path', label: 'Search path' },
    { state: 'active', label: 'Moving up' },
    { state: 'swap', label: 'Rotated' },
    { state: 'new', label: 'Inserted' },
    { state: 'removed', label: 'Being removed' },
  ],
  fields: [],
  ops: [
    { id: 'insert', label: 'Insert', needsValue: true },
    { id: 'search', label: 'Search', needsValue: true },
    { id: 'delete', label: 'Delete', needsValue: true },
  ],
  valueLabel: 'Key (insert accepts several)',
  valuePlaceholder: '17',
  code: {
    insert: SPLAY,
    search: SPLAY,
    delete: [...SPLAY, 'root ← splay(max of left tree); attach the right tree'],
  },
  initial: [
    ['insert', '10, 20, 30, 40, 50, 60, 70'],
    ['search', '10'],
  ],
  randomValue: (rand) => String(randomInt(rand, 1, 99)),
  create: () => new SplayMachine(),
};
