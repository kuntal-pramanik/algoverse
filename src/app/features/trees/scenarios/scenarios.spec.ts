import { defaultsOf } from '../../../layout/scenario-page/scenario';
import { TREE_PRACTICE } from './tree-practice';
import { TREE_RACE } from './tree-race';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { BPlusMachine } from './b-plus-tree';
import { BUILD_TREE } from './build-tree';
import { LazySegmentMachine } from './lazy-segment-tree';
import { RotNode } from './rotating-tree';
import { RUNNING_MEDIAN } from './running-median';
import { SkipListMachine } from './skip-list';
import { SPARSE_TABLE } from './sparse-table';
import { SplayMachine } from './splay-tree';
import { TOP_K } from './top-k';
import { TreapMachine } from './treap';

/** Random inserts / deletes / searches checked against a plain sorted set. */
function fuzz(
  m: { op(id: string, v: string): { vars?: unknown }[] },
  keys: () => number[],
  verify: () => void = () => undefined,
) {
  const rand = seededRandom(3);
  const model = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const k = randomInt(rand, 1, 25);
    const roll = rand();
    if (roll < 0.45 && model.size < 13) {
      m.op('insert', String(k));
      model.add(k);
    } else if (roll < 0.85) {
      m.op('delete', String(k));
      model.delete(k);
    } else {
      const frames = m.op('search', String(k));
      expect(JSON.stringify(frames.at(-1)!.vars)).toContain(`"found":${model.has(k)}`);
    }
    expect(keys()).toEqual([...model].sort((a, b) => a - b));
    verify();
  }
}

describe('tree scenarios', () => {
  it('skip list stays sorted under random operations', () => {
    const m = new SkipListMachine();
    fuzz(m, () => m.keys());
  });

  it('treap keeps search order and heap order', () => {
    const m = new TreapMachine();
    const heap = (n: RotNode | null): void => {
      if (!n) return;
      for (const c of [n.left, n.right])
        if (c) {
          expect(c.priority).toBeLessThan(n.priority);
          expect(c.parent).toBe(n);
          heap(c);
        }
    };
    fuzz(
      m,
      () => m.tree.keys(),
      () => heap(m.tree.root),
    );
  });

  it('splay tree keeps order and moves the last key to the root', () => {
    const m = new SplayMachine();
    fuzz(m, () => m.tree.keys());
    m.op('insert', '1, 2, 3, 4, 5');
    m.op('search', '2');
    expect(m.tree.root!.key).toBe(2);
  });

  it('B+ tree keeps its invariants and answers ranges', () => {
    const m = new BPlusMachine();
    fuzz(
      m,
      () => m.keys(),
      () => m.check(),
    );
    const b = new BPlusMachine();
    b.op('insert', '5, 12, 20, 28, 35, 41, 50, 63, 70');
    expect(b.op('range', '12-50').at(-1)!.vars!['result']).toBe('12 20 28 35 41 50');
    expect(b.op('range', '71-90').at(-1)!.vars!['result']).toBe('');
    expect(() => b.op('range', '9')).toThrow(/low-high/);
  });

  it('lazy segment tree matches a plain array', () => {
    const rand = seededRandom(4);
    const a = [2, 1, 5, 3, 4, 2, 6];
    const m = new LazySegmentMachine(a);
    for (let i = 0; i < 200; i++) {
      const l = randomInt(rand, 0, 6);
      const r = randomInt(rand, l, 6);
      if (rand() < 0.5) {
        const by = randomInt(rand, -9, 9);
        m.op('add', `${l}-${r} ${by < 0 ? '-' : '+'}${Math.abs(by)}`);
        for (let k = l; k <= r; k++) a[k] += by;
      } else {
        const want = a.slice(l, r + 1).reduce((x, y) => x + y, 0);
        expect(m.op('sum', `${l}-${r}`).at(-1)!.vars!['result']).toBe(want);
      }
      expect(m.values()).toEqual(a);
    }
    expect(() => m.op('add', '1-3')).toThrow(/amount/);
    expect(() => m.op('sum', '1-9')).toThrow(/inside 0-6/);
  });

  it('sparse table answers every range', () => {
    const a = [7, 2, 3, 0, 5, 10, 3];
    for (let l = 0; l < a.length; l++)
      for (let r = l; r < a.length; r++)
        expect(
          SPARSE_TABLE.run({ values: a.join(), query: `${l}-${r}` }).at(-1)!.vars!['result'],
        ).toBe(Math.min(...a.slice(l, r + 1)));
  });

  it('rebuilds the tree from both kinds of orders and rejects impossible ones', () => {
    const run = (mode: string, order: string, inorder: string) =>
      BUILD_TREE.run({ mode, order, inorder }).at(-1)!.vars!['level order'];
    expect(run('pre', 'A B D E C F', 'D B E A C F')).toBe('A B C D E F');
    expect(run('post', 'D E B F C A', 'D B E A C F')).toBe('A B C D E F');
    expect(() => run('pre', 'A B C', 'C A B')).toThrow(/cannot come from one tree/);
    expect(() => run('pre', 'A B', 'A C')).toThrow(/same labels/);
    expect(() => run('pre', 'A A', 'A A')).toThrow(/different/);
  });

  it('running median and top k match sorting', () => {
    const a = [5, 15, 1, 3, 8, 7, 9, 2, 8];
    const medians = a.map((_, i) => {
      const s = a.slice(0, i + 1).sort((x, y) => x - y);
      return (s[i >> 1] + s[(i + 1) >> 1]) / 2;
    });
    expect(RUNNING_MEDIAN.run({ stream: a.join() }).at(-1)!.vars!['medians']).toBe(
      medians.join(' '),
    );
    const sorted = [...a].sort((x, y) => y - x);
    for (let k = 1; k <= a.length; k++)
      expect(TOP_K.run({ values: a.join(), k: String(k) }).at(-1)!.vars!['result']).toBe(
        sorted.slice(0, k).join(' '),
      );
  });

  it('tree race shows that sorted keys only ruin the plain tree', () => {
    const last = TREE_RACE.run(defaultsOf(TREE_RACE)).at(-1)!;
    expect(last.vars!['Plain BST: height']).toBe(7);
    expect(last.vars!['AVL tree: height']).toBe(3);
    for (const right of ['red-black', 'treap', 'splay'])
      expect(TREE_RACE.run({ ...defaultsOf(TREE_RACE), right }).length).toBeGreaterThan(10);
  });

  it('traversal practice asks for the textbook orders', () => {
    const orders: Record<string, string> = {
      inorder: '1 2 3 4 5',
      preorder: '4 2 1 3 5',
      postorder: '1 3 2 5 4',
      levelorder: '4 2 5 1 3',
    };
    for (const [task, order] of Object.entries(orders)) {
      const ex = TREE_PRACTICE.create({ task, keys: '4, 2, 5, 1, 3' });
      const got: string[] = [];
      while (ex.question()) {
        got.push(ex.solution());
        ex.answer(ex.solution());
      }
      expect(got.join(' '), task).toBe(order);
    }
    const ex = TREE_PRACTICE.create({ task: 'inorder', keys: '2, 1, 3' });
    expect(ex.answer('2')).toMatchObject({ right: false });
    expect(ex.answer('1').right).toBe(true);
    expect(ex.answer('1').note).toContain('already visited');
  });
});
