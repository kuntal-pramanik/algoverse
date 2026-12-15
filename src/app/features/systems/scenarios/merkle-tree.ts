import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, cellsPanel, plural, treePanel } from '../../../ui/scene-view/scene';
import { shortHash } from './hash';

interface HashNode {
  readonly id: number;
  readonly hash: string;
  readonly kids: readonly HashNode[];
  readonly from: number;
  readonly to: number;
}

/** Levels from the leaves (index 0) to the root; a node without partner moves up unchanged. */
export function merkleLevels(blocks: readonly string[]): HashNode[][] {
  let id = 0;
  const levels: HashNode[][] = [
    blocks.map((b, i) => ({ id: id++, hash: shortHash(b), kids: [], from: i, to: i })),
  ];
  while (levels[levels.length - 1].length > 1) {
    const below = levels[levels.length - 1];
    const up: HashNode[] = [];
    for (let i = 0; i < below.length; i += 2) {
      const [l, r] = [below[i], below[i + 1]];
      up.push(
        r
          ? { id: id++, hash: shortHash(l.hash + r.hash), kids: [l, r], from: l.from, to: r.to }
          : l,
      );
    }
    levels.push(up);
  }
  return levels;
}

const parseBlocks = (text: string | undefined, what: string): string[] => {
  const out = (text ?? '')
    .split(',')
    .map((b) => b.trim())
    .filter(Boolean);
  if (out.length < 2) throw new InputError(`Enter at least 2 ${what}, separated by commas.`);
  if (out.length > 8) throw new InputError(`Please use at most 8 ${what}.`);
  if (out.some((b) => b.length > 12)) throw new InputError('Keep each block to 12 characters.');
  return out;
};

const MODES = {
  build: [
    'leaf[i] ← hash(block[i])',
    'while more than one node is left',
    '  parent ← hash(left + right) for each pair',
    '  a node without partner moves up as it is',
    'root = fingerprint of all blocks',
  ],
  proof: [
    'h ← hash(block[i])',
    'while not at the root',
    '  h ← hash(h + sibling), in left-right order',
    'compare h with the trusted root',
    'equal → the block is genuine and in place i',
  ],
  diff: [
    'compare the two root hashes',
    '  equal: everything below is identical – skip it',
    '  different: compare the children',
    'a different leaf is a block to repair',
  ],
};

export const MERKLE_TREE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'merkle-tree',
  legend: [
    { state: 'active', label: 'Being computed' },
    { state: 'compare', label: 'Hashes used' },
    { state: 'found', label: 'Same / verified' },
    { state: 'removed', label: 'Different' },
    { state: 'muted', label: 'Not needed' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Task',
      kind: 'choice',
      default: 'build',
      options: [
        { id: 'build', label: 'Build' },
        { id: 'proof', label: 'Verify one block' },
        { id: 'diff', label: 'Compare two copies' },
      ],
    },
    {
      id: 'blocks',
      label: 'Data blocks',
      kind: 'text',
      default: 'ann 5, bob 3, cat 8, dan 1, eve 4, fox 7',
    },
    {
      id: 'copy',
      label: 'Second copy (compare)',
      kind: 'text',
      default: 'ann 5, bob 3, cat 9, dan 1, eve 4, fox 7',
    },
    { id: 'index', label: 'Block to verify', kind: 'number', default: '2', min: 0, max: 7 },
  ],
  help: 'Hashes are shortened to four characters so they fit into the drawing; real systems use 64.',
  code: (v) => MODES[v['mode'] as keyof typeof MODES] ?? MODES.build,
  random: (rand) => {
    const blocks = Array.from(
      { length: randomInt(rand, 4, 8) },
      (_, i) => `${'abcdefgh'[i]}${randomInt(rand, 1, 99)}`,
    );
    const copy = [...blocks];
    copy[randomInt(rand, 0, copy.length - 1)] += 'x';
    return {
      blocks: blocks.join(', '),
      copy: copy.join(', '),
      index: String(randomInt(rand, 0, blocks.length - 1)),
    };
  },
  run: (v) => {
    const mode = v['mode'] in MODES ? v['mode'] : 'build';
    const blocks = parseBlocks(v['blocks'], 'data blocks');
    const levels = merkleLevels(blocks);
    const root = levels[levels.length - 1][0];
    const marks = new Map<number, VisualState>();
    const tree = (label: string, r: HashNode, visible: (n: HashNode) => boolean, m = marks) =>
      treePanel(
        label,
        r,
        (n) => n.kids,
        (n) => ({
          id: n.id,
          label: visible(n) ? n.hash : '?',
          shape: 'rect' as const,
          width: 54,
          sub: n.kids.length ? undefined : `block ${n.from}`,
          state: m.get(n.id) ?? 'default',
        }),
        { xGap: 70, yGap: 78, radius: 18 },
      );

    if (mode === 'build') {
      const known = new Set<number>();
      let blockMarks: Record<number, VisualState> = {};
      const t = new SceneTracer((): Scene => ({
        panels: [
          { ...cellsPanel('data blocks', blocks, blockMarks), size: 76 },
          tree('hash tree', root, (n) => known.has(n.id)),
        ],
      }));
      t.snap(
        'Goal: one short fingerprint for a lot of data that also tells WHERE something changed. Hash every block, then hash pairs of hashes, up to a single root.',
        -1,
        { blocks: blocks.length },
      );
      for (const n of levels[0]) {
        known.add(n.id);
        marks.clear();
        marks.set(n.id, 'active');
        blockMarks = { [n.from]: 'compare' };
        t.snap(`Leaf ${n.from}: hash("${blocks[n.from]}") = ${n.hash}.`, 0, { hash: n.hash });
      }
      blockMarks = {};
      for (const level of levels.slice(1))
        for (const n of level) {
          marks.clear();
          marks.set(n.id, 'active');
          if (known.has(n.id)) {
            t.snap(`${n.hash} has no partner on this level, so it moves up unchanged.`, 3);
            continue;
          }
          known.add(n.id);
          const [l, r] = n.kids;
          marks.set(l.id, 'compare');
          marks.set(r.id, 'compare');
          t.snap(
            `hash(${l.hash} + ${r.hash}) = ${n.hash}: covers the blocks ${n.from}–${n.to}.`,
            2,
            {
              hash: n.hash,
            },
          );
        }
      marks.clear();
      marks.set(root.id, 'found');
      return t.finish(
        `The root is ${root.hash}. Change a single letter in any block and every hash above it, including the root, changes.`,
        4,
        { root: root.hash },
      );
    }

    if (mode === 'proof') {
      const i = parseOneInt(v['index'], 'the block to verify', 0, 7);
      if (i >= blocks.length)
        throw new InputError(`There is no block ${i}; the last one is ${blocks.length - 1}.`);
      const known = new Set<number>([root.id]);
      const t = new SceneTracer((): Scene => ({
        chips: [{ label: 'hashes received', value: received }],
        panels: [
          {
            ...cellsPanel(
              'data blocks',
              blocks.map((b, k) => (k === i ? b : '?')),
              { [i]: 'compare' },
            ),
            size: 76,
          },
          tree('what the verifier knows', root, (n) => known.has(n.id)),
        ],
      }));
      let received = 0;
      marks.set(root.id, 'pivot');
      t.snap(
        `Goal: prove that "${blocks[i]}" is block ${i} without sending the other blocks. The verifier already trusts only the root ${root.hash}.`,
        -1,
        { block: i },
      );
      let node = levels[0][i];
      let h = shortHash(blocks[i]);
      known.add(node.id);
      marks.set(node.id, 'active');
      t.snap(`Hash the block itself: hash("${blocks[i]}") = ${h}.`, 0, { h });
      for (const level of levels.slice(1)) {
        const parent = level.find((n) => n.from <= i && i <= n.to)!;
        if (parent === node) continue;
        const [l, r] = parent.kids;
        const sibling = l === node ? r : l;
        known.add(sibling.id);
        received++;
        marks.set(node.id, 'visited');
        marks.set(sibling.id, 'compare');
        const before = h;
        h = l === node ? shortHash(h + sibling.hash) : shortHash(sibling.hash + h);
        if (parent !== root) known.add(parent.id);
        marks.set(parent.id, 'active');
        t.snap(
          `Receive the sibling hash ${sibling.hash} and combine: hash(${l === node ? `${before} + ${sibling.hash}` : `${sibling.hash} + ${before}`}) = ${h}.`,
          2,
          { h, received },
        );
        node = parent;
      }
      marks.set(root.id, 'found');
      return t.finish(
        `We computed ${h}, the trusted root is ${root.hash}: they match, so the block is genuine. Only ${plural(received, 'hash', 'hashes')} had to be sent instead of ${blocks.length - 1} other blocks.`,
        4,
        { valid: h === root.hash, received },
      );
    }

    const copy = parseBlocks(v['copy'], 'blocks in the second copy');
    if (copy.length !== blocks.length)
      throw new InputError(
        `Both copies need the same number of blocks (${blocks.length} and ${copy.length}).`,
      );
    const other = merkleLevels(copy);
    const root2 = other[other.length - 1][0];
    let compared = 0;
    const bad: number[] = [];
    const t = new SceneTracer((): Scene => ({
      chips: [{ label: 'hashes compared', value: compared }],
      panels: [tree('copy 1', root, () => true), tree('copy 2', root2, () => true)],
    }));
    t.snap(
      'Goal: find out which blocks differ between two servers without sending all the data. Start at the roots and only go down where the hashes differ.',
      -1,
      { blocks: blocks.length },
    );
    const mute = (n: HashNode): void => {
      marks.set(n.id, 'muted');
      n.kids.forEach(mute);
    };
    // both trees have the same shape, so nodes correspond by id
    const compare = (a: HashNode, b: HashNode): void => {
      compared++;
      const part = a.from === a.to ? `block ${a.from}` : `blocks ${a.from}–${a.to}`;
      if (a.hash === b.hash) {
        mute(a);
        marks.set(a.id, 'found');
        t.snap(
          `${a.hash} = ${b.hash}: ${part} are the same in both copies. Skip everything below.`,
          1,
          {
            compared,
          },
        );
        return;
      }
      marks.set(a.id, 'removed');
      const leaf = !a.kids.length;
      t.snap(
        `${a.hash} ≠ ${b.hash}: something in ${part} differs. ${leaf ? `That is a block to repair: "${blocks[a.from]}" vs "${copy[a.from]}".` : 'Look at both children.'}`,
        leaf ? 3 : 2,
        { compared },
      );
      if (leaf) bad.push(a.from);
      else a.kids.forEach((k, i) => compare(k, b.kids[i]));
    };
    compare(root, root2);
    return t.finish(
      bad.length
        ? `${plural(bad.length, 'block')} to repair: ${bad.join(', ')}. We compared ${plural(compared, 'hash', 'hashes')}; with a million blocks and one difference it would be about 40.`
        : 'The roots are equal, so both copies are identical – one comparison was enough.',
      bad.length ? 3 : 1,
      { different: bad.join(' '), compared },
    );
  },
};
