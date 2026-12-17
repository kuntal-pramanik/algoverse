import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { CallTracker } from '../../../shared/player/calls';
import { randomInt, shuffle } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, treePanel } from '../../../ui/scene-view/scene';

interface TNode {
  readonly v: string;
  left: TNode | null;
  right: TNode | null;
}

const split = (text: string | undefined, what: string): string[] => {
  const out = (text ?? '').split(/[\s,;]+/).filter(Boolean);
  if (!out.length) throw new InputError(`Enter the ${what} order, e.g. A, B, C.`);
  if (out.length > 14) throw new InputError('Please use at most 14 nodes.');
  const long = out.find((x) => x.length > 3);
  if (long) throw new InputError(`"${long}" is too long – use labels of up to 3 characters.`);
  if (new Set(out).size !== out.length)
    throw new InputError(`Every label in the ${what} order must be different.`);
  return out;
};

export const BUILD_TREE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'build-tree',
  legend: [
    { state: 'pivot', label: 'Root of this part' },
    { state: 'active', label: 'Left subtree' },
    { state: 'frontier', label: 'Right subtree' },
    { state: 'visited', label: 'Already placed' },
    { state: 'new', label: 'New node' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Given orders',
      kind: 'choice',
      default: 'pre',
      options: [
        { id: 'pre', label: 'Preorder + inorder' },
        { id: 'post', label: 'Postorder + inorder' },
      ],
    },
    { id: 'order', label: 'Preorder / postorder', kind: 'text', default: 'A, B, D, E, C, F' },
    { id: 'inorder', label: 'Inorder', kind: 'text', default: 'D, B, E, A, C, F' },
  ],
  examples: [{ label: 'Postorder example', values: { mode: 'post', order: 'D, E, B, F, C, A' } }],
  help: 'The first box holds the preorder or the postorder, depending on the switch above the canvas.',
  code: (v) =>
    v['mode'] === 'post'
      ? [
          'build(part):',
          '  if the part is empty: return none',
          '  root ← last unused value of the postorder',
          '  split the inorder part at root',
          '  root.right ← build(right part)   ▸ right first!',
          '  root.left ← build(left part)',
          '  return root',
        ]
      : [
          'build(part):',
          '  if the part is empty: return none',
          '  root ← next unused value of the preorder',
          '  split the inorder part at root',
          '  root.left ← build(left part)',
          '  root.right ← build(right part)',
          '  return root',
        ],
  random: (rand, v) => {
    const n = randomInt(rand, 5, 9);
    const keys = shuffle(
      Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i)),
      randomInt(rand, 1, 1e6),
    );
    const walk = (l: number, r: number, post: boolean): string[] => {
      if (l > r) return [];
      // a split that depends only on the range gives both orders the same tree
      const m = l + ((l * 7 + r * 3) % (r - l + 1));
      const kids = [...walk(l, m - 1, post), ...walk(m + 1, r, post)];
      return post ? [...kids, keys[m]] : [keys[m], ...kids];
    };
    return { order: walk(0, n - 1, v['mode'] === 'post').join(', '), inorder: keys.join(', ') };
  },
  run: (v) => {
    const post = v['mode'] === 'post';
    const name = post ? 'postorder' : 'preorder';
    const order = split(v['order'], name);
    const inorder = split(v['inorder'], 'inorder');
    if (order.length !== inorder.length || order.some((x) => !inorder.includes(x)))
      throw new InputError('Both orders must contain exactly the same labels.');
    let root: TNode | null = null;
    let next = post ? order.length - 1 : 0;
    const placed = new Set<string>();
    let inMarks: Record<number, VisualState> = {};
    let fresh = '';
    const t = new SceneTracer(() => ({
      panels: [
        cellsPanel(
          name,
          order,
          Object.fromEntries(
            order.map((x, i) => [i, x === fresh ? 'pivot' : placed.has(x) ? 'visited' : undefined]),
          ),
        ),
        cellsPanel('inorder', inorder, inMarks),
        treePanel<TNode>(
          'tree so far',
          root,
          (n) => [n.left, n.right],
          (n) => ({ id: n.v, label: n.v, state: n.v === fresh ? 'new' : 'default' }),
          { yGap: 66 },
        ),
      ],
    }));
    t.calls = new CallTracker();
    t.snap(
      `Goal: rebuild the tree from two visiting orders. The ${name} tells us the root (it comes ${post ? 'last' : 'first'}); the inorder tells us what lies left and right of it. Repeat for both sides.`,
      0,
      { n: order.length },
    );
    const build = (l: number, r: number, link: (n: TNode) => void, side: string): void => {
      const part = inorder.slice(l, r + 1).join(' ');
      t.calls!.enter(`build(${part || '∅'})`, part || '∅');
      if (l > r) {
        t.calls!.exit('none');
        return;
      }
      const v0 = order[next];
      next += post ? -1 : 1;
      const at = inorder.indexOf(v0);
      if (at < l || at > r)
        throw new InputError(`These orders cannot come from one tree: ${v0} is on the wrong side.`);
      const node: TNode = { v: v0, left: null, right: null };
      link(node);
      placed.add(v0);
      fresh = v0;
      inMarks = {};
      for (let i = l; i <= r; i++) inMarks[i] = i === at ? 'pivot' : i < at ? 'active' : 'frontier';
      t.snap(
        `The ${post ? 'last' : 'next'} unused ${name} value is ${v0}: it is the root of ${side}. In the inorder, ${at - l ? inorder.slice(l, at).join(' ') : 'nothing'} lies left of it and ${r - at ? inorder.slice(at + 1, r + 1).join(' ') : 'nothing'} right.`,
        3,
        { root: v0, left: at - l, right: r - at },
      );
      const goLeft = () => build(l, at - 1, (n) => (node.left = n), `the left side of ${v0}`);
      const goRight = () => build(at + 1, r, (n) => (node.right = n), `the right side of ${v0}`);
      if (post) {
        goRight();
        goLeft();
      } else {
        goLeft();
        goRight();
      }
      t.calls!.exit(v0);
    };
    build(0, inorder.length - 1, (n) => (root = n), 'the whole tree');
    fresh = '';
    inMarks = {};
    const level: string[] = [];
    const queue: TNode[] = [root!];
    while (queue.length) {
      const n = queue.shift()!;
      level.push(n.v);
      for (const c of [n.left, n.right]) if (c) queue.push(c);
    }
    return t.finish(
      `All ${order.length} nodes are placed – exactly one tree has these two orders. Finding each root in the inorder with a hash map makes the whole build O(n).`,
      6,
      { root: root!['v'], 'level order': level.join(' ') },
    );
  },
};
