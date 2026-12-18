import { LaneRun, compareScenario } from '../../../layout/scenario-page/compare';
import { Machine } from '../../../layout/scenario-page/scenario';
import { parseInts } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { Scene } from '../../../ui/scene-view/scene';
import { OpResult, TreeModel } from '../models/tree';
import { AvlEngine } from '../services/avl-engine';
import { BstEngine } from '../services/bst-engine';
import { RedBlackEngine } from '../services/red-black-engine';
import { SplayMachine } from './splay-tree';
import { TreapMachine } from './treap';

interface Shape {
  readonly key: number;
  readonly left: Shape | null;
  readonly right: Shape | null;
}
/** Total comparisons needed to find every key once: the sum of all depths. */
function measure(root: Shape | null): { height: number; total: number } {
  let height = 0;
  let total = 0;
  const walk = (n: Shape | null, depth: number): void => {
    if (!n) return;
    height = Math.max(height, depth);
    total += depth;
    walk(n.left, depth + 1);
    walk(n.right, depth + 1);
  };
  walk(root, 1);
  return { height, total };
}

const costs = (root: Shape | null): LaneRun['costs'] => {
  const { height, total } = measure(root);
  return [
    { label: 'height', value: height },
    { label: 'looks to find every key', value: total },
  ];
};

function withEngine(
  engine: { insert(m: TreeModel, key: number): OpResult<TreeModel> },
  keys: readonly number[],
): LaneRun {
  let model: TreeModel = { root: null, nextId: 1 };
  const frames: Frame<Scene>[] = [];
  for (const key of keys) {
    const r = engine.insert(model, key);
    model = r.model;
    const height = measure(model.root).height;
    frames.push(
      ...r.frames.map((f) => ({
        ...f,
        state: {
          chips: [{ label: 'height', value: height }],
          panels: [
            {
              kind: 'graph' as const,
              label: 'tree',
              nodes: f.state.nodes,
              edges: f.state.edges,
              radius: 19,
            },
          ],
        },
      })),
    );
  }
  return { frames, costs: costs(model.root) };
}

function withMachine(
  m: Machine & { tree: { root: Shape | null } },
  keys: readonly number[],
): LaneRun {
  const frames = keys.flatMap((k) => m.op('insert', String(k)));
  return { frames, costs: costs(m.tree.root) };
}

export const TREE_RACE = compareScenario({
  topicId: 'tree-race',
  goal: 'insert the same keys, one by one, and see which tree stays flat.',
  options: [
    { id: 'bst', label: 'Plain BST' },
    { id: 'avl', label: 'AVL tree' },
    { id: 'red-black', label: 'Red-black tree' },
    { id: 'treap', label: 'Treap' },
    { id: 'splay', label: 'Splay tree' },
  ],
  initial: ['bst', 'avl'],
  legend: [
    { state: 'compare', label: 'Comparing' },
    { state: 'new', label: 'Inserted' },
    { state: 'swap', label: 'Rotated' },
    { state: 'visited', label: 'On the way' },
  ],
  fields: [
    {
      id: 'keys',
      label: 'Keys, in this order',
      kind: 'text',
      default: '10, 20, 30, 40, 50, 60, 70',
    },
  ],
  help: 'Sorted keys are the worst case of a plain search tree: it turns into a list.',
  examples: [
    { label: 'Well mixed', values: { keys: '40, 20, 60, 10, 30, 50, 70' } },
    { label: 'AVL vs red-black', values: { left: 'avl', right: 'red-black' } },
  ],
  random: (rand) => {
    const set = new Set<number>();
    while (set.size < 8) set.add(randomInt(rand, 1, 99));
    return { keys: [...set].join(', ') };
  },
  run: (id, v) => {
    const keys = [
      ...new Set(parseInts(v['keys'], { what: 'keys', minCount: 2, maxCount: 12, lo: 0, hi: 999 })),
    ];
    switch (id) {
      case 'avl':
        return withEngine(new AvlEngine(), keys);
      case 'red-black':
        return withEngine(new RedBlackEngine(), keys);
      case 'treap':
        return withMachine(new TreapMachine(), keys);
      case 'splay':
        return withMachine(new SplayMachine(), keys);
      default:
        return withEngine(new BstEngine(), keys);
    }
  },
});
