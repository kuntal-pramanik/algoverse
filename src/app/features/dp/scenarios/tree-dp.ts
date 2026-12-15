import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { CallTracker } from '../../../shared/player/calls';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, treePanel } from '../../../ui/scene-view/scene';

interface House {
  readonly id: string;
  readonly value: number;
  readonly kids: House[];
  take?: number;
  skip?: number;
}

/** Reads `A:3, B:2` and `A-B, A-C` (parent-child) and returns the root. */
export function parseTree(values: string | undefined, edges: string | undefined): House {
  const parts = (t: string | undefined) => (t ?? '').split(/[\s,;]+/).filter(Boolean);
  const nodes = new Map<string, House>();
  for (const p of parts(values)) {
    const m = /^([A-Z0-9]{1,3}):(\d{1,3})$/i.exec(p);
    if (!m) throw new InputError(`"${p}" is not a node. Write name:value, e.g. A:3.`);
    const id = m[1].toUpperCase();
    if (nodes.has(id)) throw new InputError(`${id} is listed twice.`);
    nodes.set(id, { id, value: Number(m[2]), kids: [] });
  }
  if (!nodes.size) throw new InputError('Enter some nodes first, e.g. A:3, B:2.');
  if (nodes.size > 14) throw new InputError('Please use at most 14 nodes.');
  const parent = new Map<string, string>();
  for (const e of parts(edges)) {
    const [a, b, more] = e.toUpperCase().split('-');
    const from = nodes.get(a);
    const to = nodes.get(b);
    if (!from || !to || more !== undefined)
      throw new InputError(`"${e}" is not an edge between two listed nodes (write A-B).`);
    if (parent.has(b)) throw new InputError(`${b} has two parents – this is not a tree.`);
    parent.set(b, a);
    from.kids.push(to);
  }
  const roots = [...nodes.values()].filter((n) => !parent.has(n.id));
  if (roots.length !== 1)
    throw new InputError('The edges must connect all nodes into one tree with a single root.');
  const count = (n: House): number => 1 + n.kids.reduce((s, k) => s + count(k), 0);
  if (count(roots[0]) !== nodes.size) throw new InputError('The edges contain a loop.');
  return roots[0];
}

export const TREE_DP: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'tree-dp',
  legend: [
    { state: 'active', label: 'Entering' },
    { state: 'compare', label: 'Children used' },
    { state: 'visited', label: 'Solved' },
    { state: 'found', label: 'Chosen' },
    { state: 'muted', label: 'Not chosen' },
  ],
  fields: [
    {
      id: 'values',
      label: 'Nodes (name:value)',
      kind: 'text',
      default: 'A:10, B:4, C:5, D:8, E:6, F:3, G:7',
    },
    {
      id: 'edges',
      label: 'Edges (parent-child)',
      kind: 'text',
      default: 'A-B, A-C, B-D, B-E, C-F, C-G',
    },
  ],
  examples: [
    {
      label: 'A chain',
      values: { values: 'A:5, B:9, C:4, D:8, E:1', edges: 'A-B, B-C, C-D, D-E' },
    },
  ],
  code: () => [
    'solve(v):',
    '  for each child c: solve(c)',
    '  take[v] ← value[v] + Σ skip[c]         ▸ children stay out',
    '  skip[v] ← Σ max(take[c], skip[c])      ▸ children are free',
    'answer ← max(take[root], skip[root])',
    'walk down again to read the chosen nodes',
  ],
  random: (rand) => {
    const n = randomInt(rand, 6, 9);
    const name = (i: number) => String.fromCharCode(65 + i);
    return {
      values: Array.from({ length: n }, (_, i) => `${name(i)}:${randomInt(rand, 1, 12)}`).join(
        ', ',
      ),
      edges: Array.from(
        { length: n - 1 },
        (_, i) => `${name(randomInt(rand, Math.max(0, i - 2), i))}-${name(i + 1)}`,
      ).join(', '),
    };
  },
  run: (v) => {
    const root = parseTree(v['values'], v['edges']);
    const marks = new Map<string, VisualState>();
    const t = new SceneTracer(() => ({
      panels: [
        treePanel(
          'tree (label = name and value, below = take / skip)',
          root,
          (n) => n.kids,
          (n) => ({
            id: n.id,
            label: `${n.id} ${n.value}`,
            sub: n.take === undefined ? undefined : `${n.take} / ${n.skip}`,
            state: marks.get(n.id) ?? 'default',
          }),
          { xGap: 70, yGap: 88, radius: 24 },
        ),
      ],
    }));
    t.calls = new CallTracker();
    t.snap(
      'Goal: pick nodes with the largest total value, but never a parent together with its child. For every node store two answers for its subtree: the best if we take the node, and the best if we skip it.',
      0,
    );
    const solve = (n: House): void => {
      t.calls!.enter(`solve(${n.id})`, n.id);
      marks.set(n.id, 'active');
      t.snap(
        n.kids.length
          ? `Enter ${n.id}: its children ${n.kids.map((k) => k.id).join(', ')} must be solved first.`
          : `${n.id} is a leaf.`,
        1,
        { v: n.id },
      );
      n.kids.forEach(solve);
      n.take = n.value + n.kids.reduce((s, k) => s + k.skip!, 0);
      n.skip = n.kids.reduce((s, k) => s + Math.max(k.take!, k.skip!), 0);
      n.kids.forEach((k) => marks.set(k.id, 'compare'));
      marks.set(n.id, 'active');
      t.snap(
        n.kids.length
          ? `take[${n.id}] = ${n.value} + ${n.kids.map((k) => k.skip).join(' + ')} = ${n.take}; skip[${n.id}] = ${n.kids.map((k) => `max(${k.take}, ${k.skip})`).join(' + ')} = ${n.skip}.`
          : `Taking ${n.id} gives ${n.take}, skipping it gives 0.`,
        n.kids.length ? 3 : 2,
        { v: n.id, take: n.take, skip: n.skip },
      );
      n.kids.forEach((k) => marks.set(k.id, 'visited'));
      marks.set(n.id, 'visited');
      t.calls!.exit(`${n.take} / ${n.skip}`);
    };
    solve(root);
    const best = Math.max(root.take!, root.skip!);
    t.snap(`At the root: max(${root.take}, ${root.skip}) = ${best}.`, 4, { best });
    const chosen: string[] = [];
    const pick = (n: House, free: boolean): void => {
      const take = free && n.take! > n.skip!;
      if (take) chosen.push(n.id);
      marks.set(n.id, take ? 'found' : 'muted');
      n.kids.forEach((k) => pick(k, !take));
    };
    pick(root, true);
    return t.finish(
      `Take ${chosen.join(', ') || 'nothing'} for a total of ${best}. Each node was handled once: O(n).`,
      5,
      { best, chosen: chosen.join(' ') },
    );
  },
};
