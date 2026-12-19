import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, plural, treePanel } from '../../../ui/scene-view/scene';

const MAX_NODES = 16;

const CODE = [
  'size(v) = 1 + the sizes of its children (from the leaves up)',
  'heavy(v) = the child with the largest size; the edge to it is heavy',
  'walk the tree, heavy child first: a chain runs down heavy edges',
  '  pos(v) = next free slot, so every chain is one block of the array',
  'path(u, v): while u and v are on different chains:',
  '  take the one whose chain head is deeper: block pos(head)…pos(u)',
  '  u ← parent(head(u)) – jump over a light edge',
  'same chain now: take the block between pos(u) and pos(v)',
  'each block is one segment-tree query: O(log n) blocks × O(log n)',
];

export interface RootedTree {
  readonly n: number;
  /** children[v] in input order, for nodes 1…n (index 0 unused). */
  readonly children: readonly (readonly number[])[];
  readonly parent: readonly number[];
}

/** Reads "1-2 1-3 2-4" as a tree on the nodes 1…n, rooted at 1. */
export function parseTree(text: string | undefined): RootedTree {
  const tokens = (text ?? '')
    .replace(/\s*-\s*/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (!tokens.length) throw new InputError('Enter the edges of the tree first, e.g. 1-2 1-3 2-4.');
  const n = tokens.length + 1;
  if (n > MAX_NODES)
    throw new InputError(`Please use at most ${MAX_NODES} nodes (${MAX_NODES - 1} edges).`);
  const adj: number[][] = Array.from({ length: n + 1 }, () => []);
  for (const tok of tokens) {
    const m = /^(\d{1,2})-(\d{1,2})$/.exec(tok);
    if (!m) throw new InputError(`"${tok}" is not an edge: write two node numbers, e.g. 2-5.`);
    const [a, b] = [Number(m[1]), Number(m[2])];
    for (const x of [a, b])
      if (x < 1 || x > n)
        throw new InputError(
          `With ${tokens.length} edges the nodes must be numbered 1 to ${n} (found ${x}).`,
        );
    if (a === b) throw new InputError(`"${tok}" connects a node to itself.`);
    if (adj[a].includes(b)) throw new InputError(`The edge ${a}-${b} appears twice.`);
    adj[a].push(b);
    adj[b].push(a);
  }
  const parent = new Array<number>(n + 1).fill(0);
  const children: number[][] = Array.from({ length: n + 1 }, () => []);
  const seen = new Set([1]);
  const queue = [1];
  while (queue.length) {
    const v = queue.shift()!;
    for (const w of adj[v])
      if (!seen.has(w)) {
        seen.add(w);
        parent[w] = v;
        children[v].push(w);
        queue.push(w);
      }
  }
  if (seen.size !== n)
    throw new InputError('These edges do not connect all nodes into one tree – check for a cycle.');
  return { n, children, parent };
}

/** Sum of the values on the path u–v by walking up to the common ancestor. */
export function naivePathSum(t: RootedTree, values: readonly number[], u: number, v: number) {
  const depth = (x: number) => {
    let d = 0;
    while (x !== 1) {
      x = t.parent[x];
      d++;
    }
    return d;
  };
  let [a, b] = [u, v];
  let sum = 0;
  let steps = 0;
  while (depth(a) > depth(b)) {
    sum += values[a - 1];
    a = t.parent[a];
    steps++;
  }
  while (depth(b) > depth(a)) {
    sum += values[b - 1];
    b = t.parent[b];
    steps++;
  }
  while (a !== b) {
    sum += values[a - 1] + values[b - 1];
    a = t.parent[a];
    b = t.parent[b];
    steps += 2;
  }
  return { sum: sum + values[a - 1], steps: steps + 1, lca: a };
}

export const HEAVY_LIGHT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'heavy-light',
  legend: [
    { state: 'sorted', label: 'Heavy edge / chain' },
    { state: 'active', label: 'Being worked on' },
    { state: 'found', label: 'On the query path' },
    { state: 'compare', label: 'Chain head' },
    { state: 'visited', label: 'Done' },
  ],
  fields: [
    {
      id: 'edges',
      label: 'Edges (nodes 1…n, root 1)',
      kind: 'text',
      default: '1-2 1-3 2-4 2-5 3-6 3-7 4-8 5-9 5-10 6-11 9-12 9-13',
    },
    {
      id: 'values',
      label: 'Value of node 1, 2, 3 …',
      kind: 'text',
      default: '5, 3, 8, 2, 7, 1, 4, 6, 9, 2, 3, 5, 1',
    },
    { id: 'u', label: 'Path from u', kind: 'number', default: '13', min: 1, max: MAX_NODES },
    { id: 'v', label: 'to v', kind: 'number', default: '7', min: 1, max: MAX_NODES },
  ],
  examples: [
    { label: 'Path inside one chain', values: { u: '1', v: '12' } },
    {
      label: 'A long thin line',
      values: { edges: '1-2 2-3 3-4 4-5 5-6 6-7', values: '1, 2, 3, 4, 5, 6, 7', u: '7', v: '2' },
    },
    {
      label: 'A star: only light edges',
      values: { edges: '1-2 1-3 1-4 1-5 1-6', values: '9, 1, 2, 3, 4, 5', u: '4', v: '6' },
    },
  ],
  help: 'Edges connect node numbers 1…n (n − 1 edges); node 1 is the root. The query adds up the values of every node on the path from u to v.',
  code: () => CODE,
  random: (rand, v) => {
    const n = randomInt(rand, 5, 15);
    const edges = Array.from({ length: n - 1 }, (_, i) => `${randomInt(rand, 1, i + 1)}-${i + 2}`);
    return {
      ...v,
      edges: edges.join(' '),
      values: Array.from({ length: n }, () => randomInt(rand, 1, 9)).join(', '),
      u: String(randomInt(rand, 1, n)),
      v: String(randomInt(rand, 1, n)),
    };
  },
  run: (v) => {
    const tree = parseTree(v['edges']);
    const { n, children, parent } = tree;
    const values = parseInts(v['values'], {
      what: 'values',
      minCount: n,
      maxCount: n,
      lo: -99,
      hi: 99,
    });
    let u = parseOneInt(v['u'], 'u', 1, n);
    let w = parseOneInt(v['v'], 'v', 1, n);
    const [u0, v0] = [u, w];
    const size = new Array<number>(n + 1).fill(0);
    const heavy = new Array<number>(n + 1).fill(0);
    const head = new Array<number>(n + 1).fill(0);
    const pos = new Array<number>(n + 1).fill(-1);
    const depth = new Array<number>(n + 1).fill(0);
    const marks = new Map<number, VisualState>();
    const cellMarks = new Map<number, VisualState>();
    let stage: 'size' | 'pos' = 'size';
    let order: number[] = [];

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'nodes', value: n },
        { label: 'chains', value: new Set(head.slice(1).filter(Boolean)).size || '–' },
        { label: 'path', value: `${u0} → ${v0}` },
      ],
      panels: [
        treePanel(
          'tree (badge: subtree size, later position)',
          1,
          (x) => children[x],
          (x) => ({
            id: x,
            label: String(x),
            sub: `val ${values[x - 1]}`,
            badge:
              stage === 'size'
                ? size[x]
                  ? `size ${size[x]}`
                  : undefined
                : pos[x] >= 0
                  ? `#${pos[x]}`
                  : undefined,
            state: marks.get(x) ?? 'default',
          }),
          {
            xGap: 50,
            yGap: 76,
            edge: (p, c) => (heavy[p] === c ? { state: 'sorted' } : { state: 'muted' }),
          },
        ),
        cellsPanel(
          'values in chain order (one block per chain)',
          order.length ? order.map((x) => values[x - 1]) : ['–'],
          Object.fromEntries([...cellMarks]),
          [],
          order.length ? order.map((x) => `#${pos[x]} n${x}`) : [''],
        ),
      ],
    }));

    t.snap(
      `Goal: answer questions about the path between two nodes – here the sum of the values from ${u0} to ${v0} – fast, even when asked many times. Heavy-light decomposition cuts the tree into chains so that every path crosses only O(log n) of them. Stored one after another in an array, each chain piece is one range a segment tree answers in O(log n).`,
      -1,
      { n, u: u0, v: v0 },
    );

    // sizes, from the leaves up (children before their parent)
    const post: number[] = [];
    const visit = (x: number, d: number) => {
      depth[x] = d;
      for (const c of children[x]) visit(c, d + 1);
      post.push(x);
    };
    visit(1, 0);
    for (const x of post) {
      size[x] = 1 + children[x].reduce((s, c) => s + size[c], 0);
      if (!children[x].length) continue;
      marks.clear();
      marks.set(x, 'active');
      children[x].forEach((c) => marks.set(c, 'visited'));
      t.snap(
        `size(${x}) = 1 + ${children[x].map((c) => `size(${c})`).join(' + ')} = 1 + ${children[x].map((c) => size[c]).join(' + ')} = ${size[x]}.`,
        0,
        { node: x, size: size[x] },
      );
    }
    const picks: string[] = [];
    for (let x = 1; x <= n; x++) {
      if (!children[x].length) continue;
      heavy[x] = children[x].reduce((b, c) => (size[c] > size[b] ? c : b), children[x][0]);
      picks.push(`${x}→${heavy[x]}`);
    }
    marks.clear();
    t.snap(
      `Heavy child = the child with the biggest subtree: ${picks.join(', ')}. Following a light edge downward at least halves the subtree size, so a path meets at most log₂ ${n} ≈ ${Math.floor(Math.log2(n))} light edges.`,
      1,
      { 'heavy edges': picks.length },
    );

    // chains: heavy child first, so every chain gets consecutive positions
    stage = 'pos';
    const heads: number[] = [1];
    while (heads.length) {
      const h = heads.shift()!;
      const chain: number[] = [];
      for (let x = h; x; x = heavy[x]) {
        head[x] = h;
        pos[x] = order.length;
        order = [...order, x];
        chain.push(x);
        for (const c of children[x]) if (c !== heavy[x]) heads.push(c);
      }
      marks.clear();
      cellMarks.clear();
      chain.forEach((x) => {
        marks.set(x, x === h ? 'compare' : 'active');
        cellMarks.set(pos[x], 'active');
      });
      t.snap(
        `Chain with head ${h}: ${chain.join(' → ')} gets positions ${pos[h]}${chain.length > 1 ? `…${pos[h] + chain.length - 1}` : ''} – one unbroken block of the array.${chain.length === 1 ? ` ${h} is a leaf reached by a light edge, so its chain is just itself.` : ''}`,
        chain.length > 1 ? 2 : 3,
        { head: h, length: chain.length },
      );
    }

    // query
    marks.clear();
    cellMarks.clear();
    const blocks: string[] = [];
    let sum = 0;
    t.snap(
      `Sum on the path ${u0} → ${v0}. Repeatedly lift the node whose chain head is deeper: its whole chain piece up to the head is one block of the array.`,
      4,
      { u: u0, v: v0, 'head(u)': head[u], 'head(v)': head[w] },
    );
    while (head[u] !== head[w]) {
      if (depth[head[u]] < depth[head[w]]) [u, w] = [w, u];
      const [a, b] = [pos[head[u]], pos[u]];
      const part = order.slice(a, b + 1).reduce((s, x) => s + values[x - 1], 0);
      sum += part;
      blocks.push(`${a}…${b}`);
      for (let i = a; i <= b; i++) {
        cellMarks.set(i, 'found');
        marks.set(order[i], 'found');
      }
      t.snap(
        `head(${u}) = ${head[u]} lies deeper than head(${w}) = ${head[w]}. Take the block #${a}…#${b} (nodes ${order.slice(a, b + 1).join(', ')}): sum ${part}, total ${sum}. Then jump to parent(${head[u]}) = ${parent[head[u]]}.`,
        5,
        { block: `${a}…${b}`, part, total: sum },
      );
      u = parent[head[u]];
    }
    const [a, b] = [Math.min(pos[u], pos[w]), Math.max(pos[u], pos[w])];
    const part = order.slice(a, b + 1).reduce((s, x) => s + values[x - 1], 0);
    sum += part;
    blocks.push(`${a}…${b}`);
    for (let i = a; i <= b; i++) {
      cellMarks.set(i, 'found');
      marks.set(order[i], 'found');
    }
    t.snap(
      `${u} and ${w} are now on the same chain (head ${head[u]}): the last block is #${a}…#${b}, sum ${part}. Total ${sum}.`,
      7,
      { block: `${a}…${b}`, part, total: sum },
    );
    const naive = naivePathSum(tree, values, u0, v0);
    return t.finish(
      `The path ${u0} → ${v0} has sum ${sum}, read as ${plural(blocks.length, 'block')} of the array (${blocks.join(', ')}). Walking up node by node to the common ancestor ${naive.lca} gives the same ${naive.sum} after ${plural(naive.steps, 'step')}. With a segment tree over the array, each block costs O(log n), so a path costs O(log² n) even on a long thin tree.`,
      8,
      { sum, blocks: blocks.length, naive: naive.sum },
    );
  },
};
