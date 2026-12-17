import { Attempt, Exercise, PracticeScenario } from '../../../layout/practice-page/practice';
import { parseInts } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { Scene, treePanel } from '../../../ui/scene-view/scene';

type Task = 'inorder' | 'preorder' | 'postorder' | 'levelorder';
interface TNode {
  readonly key: number;
  left: TNode | null;
  right: TNode | null;
}
const RULE: Readonly<Record<Task, string>> = {
  inorder: 'Inorder: left subtree, then the node, then the right subtree.',
  preorder: 'Preorder: the node first, then the left and the right subtree.',
  postorder: 'Postorder: both subtrees first, the node last.',
  levelorder: 'Level order: row by row from the top, each row from left to right.',
};

export function visitOrder(root: TNode, task: Task): number[] {
  const out: number[] = [];
  if (task === 'levelorder') {
    const queue = [root];
    for (const n of queue) {
      out.push(n.key);
      for (const c of [n.left, n.right]) if (c) queue.push(c);
    }
    return out;
  }
  const walk = (n: TNode | null): void => {
    if (!n) return;
    if (task === 'preorder') out.push(n.key);
    walk(n.left);
    if (task === 'inorder') out.push(n.key);
    walk(n.right);
    if (task === 'postorder') out.push(n.key);
  };
  walk(root);
  return out;
}

/** Click the nodes in the order of a traversal. */
class TraversalExercise implements Exercise {
  private done = 0;
  private readonly order: readonly number[];

  constructor(
    private readonly root: TNode,
    private readonly task: Task,
  ) {
    this.order = visitOrder(root, task);
  }

  question(): string | null {
    if (this.done === this.order.length) return null;
    return this.done
      ? `So far: ${this.order.slice(0, this.done).join(', ')}. Which node is next?`
      : `Which node does the ${this.task} traversal output first?`;
  }

  solution(): string {
    return String(this.order[this.done]);
  }

  answer(given: string): Attempt {
    const at = this.order.indexOf(Number(given));
    if (at < 0) return { right: false, note: `There is no node ${given}.` };
    if (at < this.done) return { right: false, note: `${given} was already visited.` };
    if (at !== this.done) return { right: false, note: `${given} comes later. ${RULE[this.task]}` };
    this.done++;
    return { right: true, note: `Right, ${given}. ${RULE[this.task]}` };
  }

  summary(): string {
    return `The whole order is ${this.order.join(', ')}.${this.task === 'inorder' ? ' In a search tree, inorder is always sorted.' : ''}`;
  }

  view(): Scene {
    const seen = this.order.slice(0, this.done);
    return {
      chips: [{ label: 'order', value: seen.join(' ') || '–' }],
      panels: [
        treePanel(
          'click the next node',
          this.root,
          (n) => [n.left, n.right],
          (n) => {
            const at = seen.indexOf(n.key);
            return {
              id: n.key,
              label: String(n.key),
              badge: at >= 0 ? String(at + 1) : undefined,
              state: at < 0 ? 'default' : at === seen.length - 1 ? 'active' : 'visited',
            };
          },
          { yGap: 84 },
        ),
      ],
    };
  }
}

export const TREE_PRACTICE: PracticeScenario = {
  kind: 'practice',
  topicId: 'tree-practice',
  answerBy: 'click',
  legend: [
    { state: 'active', label: 'Last one' },
    { state: 'visited', label: 'Already visited' },
    { state: 'default', label: 'Still open' },
  ],
  fields: [
    {
      id: 'task',
      label: 'Traversal',
      kind: 'choice',
      default: 'inorder',
      options: [
        { id: 'inorder', label: 'Inorder' },
        { id: 'preorder', label: 'Preorder' },
        { id: 'postorder', label: 'Postorder' },
        { id: 'levelorder', label: 'Level order' },
      ],
    },
    {
      id: 'keys',
      label: 'Keys of the search tree',
      kind: 'text',
      default: '50, 30, 70, 20, 40, 60, 80, 35',
    },
  ],
  help: 'The keys are inserted into a binary search tree in the given order. Nothing is scored or saved.',
  random: (rand) => {
    const set = new Set<number>();
    while (set.size < 9) set.add(randomInt(rand, 1, 99));
    return { keys: [...set].join(', ') };
  },
  create: (v) => {
    const keys = parseInts(v['keys'], { what: 'keys', minCount: 2, maxCount: 15, lo: 0, hi: 999 });
    const root: TNode = { key: keys[0], left: null, right: null };
    for (const key of keys.slice(1)) {
      for (let n = root; n.key !== key;) {
        const side = key < n.key ? 'left' : 'right';
        n = n[side] ??= { key, left: null, right: null };
      }
    }
    return new TraversalExercise(root, v['task'] as Task);
  },
};
