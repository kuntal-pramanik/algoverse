import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum } from '../../../ui/graph-canvas/graph-canvas';
import {
  SceneTracer,
  cellsPanel,
  graphPanel,
  plural,
  treePanel,
} from '../../../ui/scene-view/scene';

interface TrieNode {
  readonly id: number;
  readonly char: string;
  readonly path: string;
  readonly kids: TrieNode[];
  fail: TrieNode | null;
  /** Patterns that end here, including those reached through fail links. */
  out: string[];
}

export const AHO_CORASICK: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'aho-corasick',
  legend: [
    { state: 'new', label: 'New node' },
    { state: 'active', label: 'Current state' },
    { state: 'pivot', label: 'Fail link target' },
    { state: 'found', label: 'Pattern ends here / match' },
  ],
  fields: [
    { id: 'patterns', label: 'Patterns', kind: 'text', default: 'he, she, his, hers' },
    { id: 'text', label: 'Text', kind: 'text', default: 'ushers' },
  ],
  examples: [
    { label: 'Overlapping', values: { patterns: 'a, ab, bab, bc, bca, c, caa', text: 'abccab' } },
  ],
  help: 'Dashed arrows are fail links. Links that go back to the root are left out to keep the drawing readable.',
  code: () => [
    'insert every pattern into a trie',
    'for each node in BFS order',
    '  fail[node] ← longest proper suffix that is also in the trie',
    '  out[node] ← own pattern + out[fail[node]]',
    'state ← root',
    'for each character c of the text',
    '  while state has no child c and state ≠ root: state ← fail[state]',
    '  state ← child c (or root)',
    '  report every pattern in out[state]',
  ],
  random: (rand) => {
    const word = (n: number) =>
      Array.from({ length: n }, () => 'abc'[randomInt(rand, 0, 2)]).join('');
    return {
      patterns: [...new Set([word(2), word(2), word(3), word(3)])].join(', '),
      text: word(12),
    };
  },
  run: (v) => {
    const patterns = [
      ...new Set(
        (v['patterns'] ?? '')
          .toLowerCase()
          .split(/[\s,;]+/)
          .filter(Boolean),
      ),
    ];
    if (!patterns.length) throw new InputError('Enter some patterns, e.g. he, she, his.');
    if (patterns.length > 8) throw new InputError('Please use at most 8 patterns.');
    for (const p of patterns) parseText(p, 'pattern', 8, /[a-z0-9]/);
    const text = parseText(v['text'], 'text', 20).toLowerCase();

    let seq = 0;
    const make = (char: string, path: string): TrieNode => ({
      id: seq++,
      char,
      path,
      kids: [],
      fail: null,
      out: [],
    });
    const root = make('', '');
    const all: TrieNode[] = [root];
    let marks = new Map<number, VisualState>();
    let textMarks: Record<number, VisualState> = {};
    let at = -1;
    const matches: string[] = [];
    const name = (n: TrieNode) => (n === root ? 'the root' : `"${n.path}"`);
    const t = new SceneTracer(() => {
      const tree = treePanel(
        'automaton',
        root,
        (n) => n.kids,
        (n) => ({
          id: n.id,
          label: n === root ? '•' : n.char,
          sub: n.out.length ? n.out.join(',') : undefined,
          state: marks.get(n.id) ?? 'default',
        }),
        { xGap: 70, yGap: 78, radius: 18 },
      );
      const fails = all
        .filter((n) => n.fail && n.fail !== root)
        .map<GraphEdgeDatum>((n) => ({
          id: `f${n.id}`,
          from: n.id,
          to: n.fail!.id,
          directed: true,
          dashed: true,
          curve: 24,
          state: 'frontier',
        }));
      return {
        chips: [
          { label: 'states', value: all.length },
          { label: 'matches', value: matches.length },
        ],
        panels: [
          cellsPanel(
            'text',
            [...text],
            textMarks,
            at >= 0 ? [{ index: at, label: 'c', tone: 'active' }] : [],
          ),
          graphPanel(tree.label, tree.nodes, [...tree.edges, ...fails], 18),
        ],
      };
    });
    t.snap(
      `Goal: find ${plural(patterns.length, 'pattern')} in one pass over the text, instead of one search per pattern. First put all patterns into a trie, then add "fail links" that say where to continue after a mismatch.`,
      0,
      { patterns: patterns.length, text: text.length },
    );
    for (const p of patterns) {
      let n = root;
      marks = new Map();
      for (const c of p) {
        let k = n.kids.find((x) => x.char === c);
        if (!k) {
          k = make(c, n.path + c);
          n.kids.push(k);
          all.push(k);
        }
        n = k;
        marks.set(k.id, 'new');
      }
      n.out.push(p);
      marks.set(n.id, 'found');
      t.snap(
        `Insert "${p}": shared beginnings reuse nodes. The last node remembers the pattern.`,
        0,
        {
          pattern: p,
          states: all.length,
        },
      );
    }
    const queue = [...root.kids];
    root.kids.forEach((k) => (k.fail = root));
    marks = new Map(root.kids.map((k) => [k.id, 'visited']));
    t.snap('Nodes of depth 1 have no shorter suffix, so their fail link is the root.', 2);
    while (queue.length) {
      const n = queue.shift()!;
      for (const k of n.kids) {
        let f = n.fail!;
        while (f !== root && !f.kids.some((x) => x.char === k.char)) f = f.fail!;
        k.fail = f.kids.find((x) => x.char === k.char && x !== k) ?? root;
        k.out = [...k.out, ...k.fail.out];
        queue.push(k);
        marks = new Map([
          [k.id, 'active'],
          [k.fail.id, 'pivot'],
        ]);
        t.snap(
          `${name(k)}: its longest proper suffix in the trie is ${name(k.fail)}, so that is its fail link.${k.fail.out.length ? ` Reaching ${name(k)} therefore also finds ${k.fail.out.join(', ')}.` : ''}`,
          k.fail.out.length ? 3 : 2,
          { node: k.path, fail: k.fail.path || 'root' },
        );
      }
    }
    let state = root;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      at = i;
      textMarks = { [i]: 'active' };
      const jumps: string[] = [];
      while (state !== root && !state.kids.some((k) => k.char === c)) {
        state = state.fail!;
        jumps.push(name(state));
      }
      state = state.kids.find((k) => k.char === c) ?? root;
      marks = new Map([[state.id, state.out.length ? 'found' : 'active']]);
      for (const p of state.out) {
        matches.push(`${p}@${i - p.length + 1}`);
        for (let x = i - p.length + 1; x <= i; x++) textMarks[x] = 'found';
      }
      t.snap(
        `Read "${c}". ${jumps.length ? `No such child, so follow fail links to ${jumps.join(', then ')}. ` : ''}We are at ${name(state)}.${state.out.length ? ` Match: ${state.out.map((p) => `"${p}" at ${i - p.length + 1}`).join(', ')}.` : ''}`,
        state.out.length ? 8 : jumps.length ? 6 : 7,
        { i, c, state: state.path || 'root' },
      );
    }
    at = -1;
    textMarks = {};
    marks = new Map();
    return t.finish(
      `${plural(matches.length, 'match', 'matches')}: ${matches.join(', ') || 'none'}. The text was read once, never going back – the cost is text length + total pattern length + matches.`,
      8,
      { matches: matches.join(' ') },
    );
  },
};
