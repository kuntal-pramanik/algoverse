import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts } from '../../../shared/input/parse';
import { CallTracker } from '../../../shared/player/calls';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, cellsPanel, plural, treePanel } from '../../../ui/scene-view/scene';

interface SegNode {
  readonly id: number;
  readonly l: number;
  readonly r: number;
  sum: number;
  /** Amount every element below still has to receive. */
  lazy: number;
  readonly left: SegNode | null;
  readonly right: SegNode | null;
}

export class LazySegmentMachine implements Machine {
  private readonly root: SegNode;
  private readonly n: number;
  private marks = new Map<number, VisualState>();
  private visited = 0;

  constructor(values: readonly number[]) {
    this.n = values.length;
    let id = 0;
    const build = (l: number, r: number): SegNode => {
      const own = id++;
      const mid = (l + r) >> 1;
      const left = l === r ? null : build(l, mid);
      const right = l === r ? null : build(mid + 1, r);
      return { id: own, l, r, lazy: 0, left, right, sum: left ? left.sum + right!.sum : values[l] };
    };
    this.root = build(0, this.n - 1);
  }

  /** Current array, including updates that are still waiting higher up. */
  values(): number[] {
    const out: number[] = [];
    const walk = (n: SegNode, add: number): void => {
      if (n.left) {
        walk(n.left, add + n.lazy);
        walk(n.right!, add + n.lazy);
      } else out.push(n.sum + add);
    };
    walk(this.root, 0);
    return out;
  }

  view(): Scene {
    return {
      chips: [{ label: 'nodes visited', value: this.visited }],
      panels: [
        treePanel(
          'sums (badge = waiting update)',
          this.root,
          (n) => [n.left, n.right],
          (n) => ({
            id: n.id,
            label: String(n.sum),
            sub: n.l === n.r ? `[${n.l}]` : `${n.l}–${n.r}`,
            badge: n.lazy ? `${n.lazy > 0 ? '+' : ''}${n.lazy}` : undefined,
            state: this.marks.get(n.id) ?? 'default',
          }),
          { yGap: 92, xGap: 60 },
        ),
        cellsPanel('array it stands for', this.values()),
      ],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    const m = /^(\d{1,2})\s*-\s*(\d{1,2})(?:\s*([+-])\s*(\d{1,3}))?$/.exec(text.trim());
    if (!m || (id === 'add') !== (m[3] !== undefined))
      throw new InputError(
        id === 'add' ? 'Write range and amount, e.g. 1-4 +3.' : 'Write a range, e.g. 2-5.',
      );
    const [l, r] = [Number(m[1]), Number(m[2])];
    if (l > r || r >= this.n) throw new InputError(`Use a range inside 0-${this.n - 1}.`);
    this.marks.clear();
    this.visited = 0;
    const t = new SceneTracer(() => this.view());
    t.calls = new CallTracker();
    if (id === 'add') {
      const by = Number(m[3] + m[4]);
      t.snap(
        `Add ${by} to every element in ${l}–${r}. A node that lies completely inside takes the update as a note ("lazy") – its children are only told when somebody needs them.`,
        0,
        { l, r, add: by },
      );
      this.add(t, this.root, l, r, by);
      this.marks.clear();
      return t.finish(
        `Done after ${plural(this.visited, 'node')}; updating ${plural(r - l + 1, 'element')} one by one would touch each leaf and its ancestors.`,
        5,
        { total: this.root.sum, visited: this.visited },
      );
    }
    t.snap(
      `Sum of ${l}–${r}: combine the fewest nodes that cover the range, pushing waiting updates down on the way.`,
      0,
      { l, r },
    );
    const sum = this.query(t, this.root, l, r);
    return t.finish(
      `The sum of ${l}–${r} is ${sum}, from ${plural(this.visited, 'visited node')}.`,
      4,
      {
        result: sum,
        visited: this.visited,
      },
    );
  }

  private push(t: SceneTracer, n: SegNode, line: number): void {
    if (!n.lazy || !n.left) return;
    const by = n.lazy;
    for (const c of [n.left, n.right!]) {
      c.sum += by * (c.r - c.l + 1);
      c.lazy += c.left ? by : 0;
      this.marks.set(c.id, 'swap');
    }
    n.lazy = 0;
    t.snap(
      `We must go below ${n.l}–${n.r}, so hand its waiting ${by > 0 ? '+' : ''}${by} down to both children first.`,
      line,
      { pushed: by },
    );
  }

  private add(t: SceneTracer, n: SegNode, l: number, r: number, by: number): void {
    t.calls!.enter(`add(${n.l}–${n.r})`, `${n.l}–${n.r}`);
    this.visited++;
    if (r < n.l || n.r < l) {
      this.marks.set(n.id, 'muted');
      t.snap(`${n.l}–${n.r} lies outside ${l}–${r}: nothing to do.`, 1);
    } else if (l <= n.l && n.r <= r) {
      const len = n.r - n.l + 1;
      n.sum += by * len;
      if (n.left) n.lazy += by;
      this.marks.set(n.id, 'found');
      t.snap(
        `${n.l}–${n.r} is completely inside: sum += ${by} · ${len}${n.left ? ', remember the update here and stop' : ''}.`,
        2,
        { node: `${n.l}–${n.r}`, sum: n.sum },
      );
    } else {
      this.marks.set(n.id, 'active');
      t.snap(`${n.l}–${n.r} is only partly inside: look at both halves.`, 3);
      this.push(t, n, 3);
      this.add(t, n.left!, l, r, by);
      this.add(t, n.right!, l, r, by);
      n.sum = n.left!.sum + n.right!.sum;
      this.marks.set(n.id, 'visited');
      t.snap(`Back at ${n.l}–${n.r}: sum = ${n.left!.sum} + ${n.right!.sum} = ${n.sum}.`, 4, {
        sum: n.sum,
      });
    }
    t.calls!.exit(String(n.sum));
  }

  private query(t: SceneTracer, n: SegNode, l: number, r: number): number {
    t.calls!.enter(`sum(${n.l}–${n.r})`, `${n.l}–${n.r}`);
    this.visited++;
    let out = 0;
    if (r < n.l || n.r < l) {
      this.marks.set(n.id, 'muted');
      t.snap(`${n.l}–${n.r} lies outside: contributes 0.`, 1);
    } else if (l <= n.l && n.r <= r) {
      out = n.sum;
      this.marks.set(n.id, 'found');
      t.snap(`${n.l}–${n.r} is completely inside: take its sum ${n.sum}.`, 2, { sum: n.sum });
    } else {
      this.marks.set(n.id, 'active');
      t.snap(`${n.l}–${n.r} is only partly inside: ask both halves.`, 3);
      this.push(t, n, 3);
      out = this.query(t, n.left!, l, r) + this.query(t, n.right!, l, r);
      this.marks.set(n.id, 'visited');
    }
    t.calls!.exit(String(out));
    return out;
  }
}

export const LAZY_SEGMENT_TREE: StructureScenario = {
  kind: 'structure',
  topicId: 'lazy-segment-tree',
  legend: [
    { state: 'active', label: 'Partly inside' },
    { state: 'found', label: 'Completely inside' },
    { state: 'muted', label: 'Outside' },
    { state: 'swap', label: 'Received a waiting update' },
    { state: 'visited', label: 'Recomputed' },
  ],
  fields: [{ id: 'values', label: 'Array', kind: 'text', default: '2, 1, 5, 3, 4, 2, 6, 1' }],
  ops: [
    { id: 'add', label: 'Add to range', needsValue: true },
    { id: 'sum', label: 'Sum of range', needsValue: true },
  ],
  valueLabel: 'Range, with an amount to add',
  valuePlaceholder: '1-4 +3  or  2-5',
  code: {
    add: [
      'add(node, l, r, v):',
      '  node outside l…r: return',
      '  node inside: sum += v · size; lazy += v; return',
      '  push lazy to the children; recurse into both',
      '  sum ← left.sum + right.sum',
      'done',
    ],
    sum: [
      'sum(node, l, r):',
      '  node outside l…r: return 0',
      '  node inside: return node.sum',
      '  push lazy to the children; ask both',
      '  return left + right',
    ],
  },
  initial: [
    ['add', '0-5 +2'],
    ['sum', '1-4'],
  ],
  randomValue: (rand) => {
    const l = randomInt(rand, 0, 3);
    return `${l}-${l + randomInt(rand, 1, 3)} +${randomInt(rand, 1, 9)}`;
  },
  create: (v) =>
    new LazySegmentMachine(parseInts(v['values'], { minCount: 2, maxCount: 12, lo: -99, hi: 99 })),
};
