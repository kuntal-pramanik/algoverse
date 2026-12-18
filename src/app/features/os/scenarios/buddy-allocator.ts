import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, plural, treePanel } from '../../../ui/scene-view/scene';
import { parseSpaceOps, randomSpaceOps } from './space-ops';

const MIN = 8;

/** A block of memory; `kids` are its two halves once it has been split. */
interface Block {
  readonly from: number;
  readonly size: number;
  owner: string;
  /** What the owner asked for. */
  need: number;
  kids: readonly [Block, Block] | null;
}
const block = (from: number, size: number): Block => ({
  from,
  size,
  owner: '',
  need: 0,
  kids: null,
});
const idOf = (b: Block) => `${b.from}:${b.size}`;

export const BUDDY_ALLOCATOR: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'buddy-allocator',
  legend: [
    { state: 'default', label: 'Free' },
    { state: 'muted', label: 'Split' },
    { state: 'visited', label: 'In use' },
    { state: 'compare', label: 'Chosen / buddy' },
    { state: 'new', label: 'New' },
    { state: 'removed', label: 'Freed / no room' },
  ],
  help: `Write A10 to ask for 10 units under the name A, and -A to give them back. The smallest block has ${MIN} units.`,
  fields: [
    {
      id: 'total',
      label: 'Memory',
      kind: 'choice',
      default: '64',
      options: [
        { id: '32', label: '32' },
        { id: '64', label: '64' },
        { id: '128', label: '128' },
      ],
    },
    { id: 'ops', label: 'Requests', kind: 'text', default: 'A7, B14, C16, -A, D20, -B, -C' },
  ],
  examples: [
    { label: 'Everything merges again', values: { ops: 'A8, -A' } },
    { label: 'Much waste inside the blocks', values: { ops: 'A17, B9, C9' } },
    { label: 'Free, but not buddies', values: { ops: 'A16, B16, C16, D16, -B, -C, E32' } },
  ],
  code: () => [
    'take(name, need):',
    `  size ← smallest power of two ≥ need (at least ${MIN})`,
    '  b ← smallest free block with b.size ≥ size; none: fail',
    '  while b.size > size: split b into two buddies; b ← left one',
    '  give b to name',
    'free(name):',
    '  b ← block of name; mark it as free',
    '  while the buddy of b is free: merge both; b ← merged block',
  ],
  random: (rand, v) => ({ ops: randomSpaceOps(rand, 3, Number(v['total']) / 3) }),
  run: (v) => {
    const total = Number(v['total']);
    const ops = parseSpaceOps(v['ops'], 'requests', 128);
    const root = block(0, total);
    const marks = new Map<string, VisualState>();
    let failed = 0;

    const leaves = (b: Block = root): Block[] => (b.kids ? b.kids.flatMap((k) => leaves(k)) : [b]);
    const wasted = () => leaves().reduce((s, b) => s + (b.owner ? b.size - b.need : 0), 0);
    const free = () => leaves().reduce((s, b) => s + (b.owner ? 0 : b.size), 0);
    const stateOf = (b: Block): VisualState =>
      marks.get(idOf(b)) ?? (b.kids ? 'muted' : b.owner ? 'visited' : 'default');
    const parentOf = (b: Block, at: Block = root): Block | null =>
      !at.kids
        ? null
        : at.kids.includes(b)
          ? at
          : parentOf(b, at.kids[b.from < at.kids[1].from ? 0 : 1]);

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'free', value: free() },
        { label: 'wasted inside blocks', value: wasted() },
        { label: 'failed', value: failed },
      ],
      panels: [
        {
          kind: 'spans',
          label: 'memory',
          min: 0,
          max: total,
          rows: ['mem'],
          spans: leaves().map((b) => ({
            id: idOf(b),
            label: b.owner ? `${b.owner} ${b.size}` : `${b.size}`,
            from: b.from,
            to: b.from + b.size,
            row: 0,
            state: stateOf(b),
          })),
        },
        treePanel(
          'blocks and their halves',
          root,
          (b) => b.kids ?? [],
          (b) => ({
            id: idOf(b),
            label: b.owner || `${b.size}`,
            sub: b.owner ? `${b.need} of ${b.size}` : b.kids ? undefined : 'free',
            state: stateOf(b),
          }),
          { xGap: 62 },
        ),
      ],
    }));
    const snap = (
      note: string,
      line: number,
      colours: readonly (readonly [Block, VisualState])[] = [],
    ) => {
      marks.clear();
      for (const [b, s] of colours) marks.set(idOf(b), s);
      t.snap(note, line, { free: free(), wasted: wasted() });
    };

    snap(
      `Goal: give out memory quickly and put free pieces together again easily. All blocks have a size that is a power of two. A block can be split into two halves, called buddies, and only buddies can merge.`,
      -1,
    );
    for (const op of ops) {
      if (op.kind === 'take') {
        const size = Math.max(MIN, 2 ** Math.ceil(Math.log2(op.size)));
        snap(
          `${op.name} asks for ${op.size}. The next power of two is ${size}${size - op.size ? `, so ${size - op.size} will be wasted inside the block` : ', an exact fit'}.`,
          1,
        );
        const fitting = leaves().filter((b) => !b.owner && b.size >= size);
        if (!fitting.length) {
          failed++;
          snap(
            free() >= size
              ? `${free()} units are free, but no single block has ${size}. Free neighbours that are not buddies cannot be joined.`
              : `No free block has ${size} units: the request fails.`,
            2,
            leaves()
              .filter((b) => !b.owner)
              .map((b) => [b, 'removed'] as const),
          );
          continue;
        }
        let b = fitting.reduce((x, y) => (y.size < x.size ? y : x));
        snap(
          `The smallest free block that is large enough has ${b.size} units and starts at ${b.from}.`,
          2,
          [[b, 'compare']],
        );
        while (b.size > size) {
          const half = b.size / 2;
          b.kids = [block(b.from, half), block(b.from + half, half)];
          const [l, r] = b.kids;
          snap(
            `${b.size} is more than ${size}: split it into two buddies of ${half}, at ${l.from} and ${r.from}. Go on with the left one.`,
            3,
            [
              [l, 'compare'],
              [r, 'new'],
            ],
          );
          b = l;
        }
        b.owner = op.name;
        b.need = op.size;
        snap(`${op.name} gets the block of ${b.size} at ${b.from}.`, 4, [[b, 'new']]);
        continue;
      }
      let b = leaves().find((x) => x.owner === op.name);
      if (!b) {
        snap(`${op.name} never got a block, so there is nothing to free.`, 5);
        continue;
      }
      b.owner = '';
      b.need = 0;
      snap(`${op.name} gives back its block of ${b.size} at ${b.from}.`, 6, [[b, 'removed']]);
      for (;;) {
        const parent = parentOf(b);
        if (!parent) {
          snap('The whole memory is one free block again.', 7, [[b, 'new']]);
          break;
        }
        const buddy: Block = parent.kids![parent.kids![0] === b ? 1 : 0];
        if (buddy.kids || buddy.owner) {
          snap(
            `Its buddy at ${buddy.from} is ${buddy.owner ? `used by ${buddy.owner}` : 'split and partly in use'}, so nothing can be merged${parent === root ? '' : ' any further'}.`,
            7,
            [
              [b, 'removed'],
              [buddy, 'compare'],
            ],
          );
          break;
        }
        snap(
          `The buddy of the block at ${b.from} is at ${b.from} XOR ${b.size} = ${b.from ^ b.size}, and it is free too.`,
          7,
          [
            [b, 'removed'],
            [buddy, 'compare'],
          ],
        );
        parent.kids = null;
        b = parent;
        snap(`Both merge into one block of ${b.size} at ${b.from}.`, 7, [[b, 'new']]);
      }
    }
    marks.clear();
    const layout = leaves()
      .map((b) => `${b.owner || 'free'}:${b.size}`)
      .join(' ');
    return t.finish(
      `${plural(failed, 'request')} failed, ${free()} units are free and ${wasted()} are wasted inside blocks (internal fragmentation). Finding the buddy is one XOR, and at most ${Math.log2(total / MIN)} splits or merges are needed per request. The Linux kernel manages its pages this way.`,
      7,
      { failed, free: free(), wasted: wasted(), layout },
    );
  },
};
