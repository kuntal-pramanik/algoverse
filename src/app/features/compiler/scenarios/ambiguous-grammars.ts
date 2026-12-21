import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { SceneTracer } from '../../../ui/scene-view/scene';
import { forestPanel, preorder, pruned, TreeNode } from './forest';
import { EXPR_GRAMMAR, ParseNode, parseGrammar, parseTrees, sentenceTokens } from './grammar';
import { oneLine } from './first-follow';

const AMBIGUOUS = 'E → E + E | E * E | ( E ) | id';
const DANGLING = 'S → if c then S | if c then S else S | go';

const asTree = (n: ParseNode, tag: string): TreeNode => ({
  id: `${tag}${n.id}`,
  label: n.sym,
  kids: n.kids.map((k) => asTree(k, tag)),
});

/** The sentence with a bracket around every piece that a rule with several symbols built. */
export function grouping(n: ParseNode): string {
  if (!n.kids.length) return n.sym;
  if (n.kids.length === 1) return grouping(n.kids[0]);
  return `(${n.kids.map(grouping).join(' ')})`;
}

const topRule = (n: ParseNode) => `${n.sym} → ${n.kids.map((k) => k.sym).join(' ')}`;

export const AMBIGUOUS_GRAMMARS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'ambiguous-grammars',
  legend: [
    { state: 'active', label: 'Just added' },
    { state: 'visited', label: 'Token' },
  ],
  help: 'Rules separated by ";", no ε-rules. Capital words are non-terminals. The search looks for two different parse trees of the same sentence; finding them proves the grammar is ambiguous.',
  fields: [
    { id: 'grammar', label: 'Grammar', kind: 'text', default: AMBIGUOUS },
    { id: 'input', label: 'Sentence', kind: 'text', default: 'id + id * id' },
  ],
  examples: [
    {
      label: 'Dangling else',
      values: { grammar: DANGLING, input: 'if c then if c then go else go' },
    },
    {
      label: 'Fixed with levels',
      values: { grammar: oneLine(EXPR_GRAMMAR), input: 'id + id * id' },
    },
    { label: 'Same operator twice', values: { input: 'id + id + id' } },
  ],
  code: () => [
    'search for a parse tree of the sentence',
    'search for a different parse tree of the same sentence',
    'two trees: the grammar is ambiguous – the sentence has two meanings',
    'only one tree: no ambiguity for this sentence',
  ],
  random: (rand) => ({
    input: ['id + id * id', 'id * id + id', 'id + id + id', '( id + id ) * id', 'id'][
      Math.floor(rand() * 5)
    ],
  }),
  run: (v) => {
    const g = parseGrammar(v['grammar']);
    if (g.prods.some((p) => !p.rhs.length))
      throw new InputError('Leave out ε-rules here: write the grammar without empty alternatives.');
    const words = sentenceTokens(g, v['input'], 12);
    if (!words.length) throw new InputError('Type a sentence first.');
    const trees = parseTrees(g, words, 2);
    const shown: TreeNode[] = [];
    const visible = [new Set<TreeNode['id']>(), new Set<TreeNode['id']>()];
    let fresh: TreeNode['id'] | null = null;
    const full = trees.map((x, i) => asTree(x, `t${i}-`));

    const t = new SceneTracer(() => ({
      chips: [{ label: 'trees found', value: shown.length }],
      panels: (full.length ? full : [{ id: 'none', label: g.start, kids: [] }]).map((tree, i) =>
        forestPanel(
          `parse tree ${i + 1}`,
          visible[i]?.size ? [pruned(tree, visible[i])] : [],
          (n) => (n.id === fresh ? 'active' : n.kids.length ? undefined : 'visited'),
          { xGap: 44 },
        ),
      ),
    }));
    t.snap(
      `Goal: can "${words.join(' ')}" be parsed in two different ways? A grammar is ambiguous when one sentence has two parse trees. Then the sentence has two meanings – for a compiler, two different programs.`,
      -1,
      {},
    );
    if (!trees.length)
      return t.finish(
        `There is no parse tree at all: "${words.join(' ')}" is not a sentence of this grammar.`,
        0,
        { trees: 0 },
      );

    trees.forEach((tree, i) => {
      shown.push(full[i]);
      const nodes = preorder(full[i]).filter((n) => n.kids.length);
      for (const n of nodes) {
        visible[i].add(n.id);
        n.kids.forEach((k) => visible[i].add(k.id));
        fresh = n.id;
        t.snap(`Tree ${i + 1}: ${n.label} → ${n.kids.map((k) => k.label).join(' ')}.`, i, {
          tree: i + 1,
        });
      }
      fresh = null;
      t.snap(`Tree ${i + 1} reads the sentence as ${grouping(tree)}.`, i, {
        tree: i + 1,
        grouping: grouping(tree),
      });
    });
    if (trees.length === 1)
      return t.finish(
        `Only one parse tree exists: for this sentence the grammar is not ambiguous. ${g.nts.length > 1 ? 'Separate levels for each precedence (like E, T, F) force one reading.' : ''}`.trim(),
        3,
        { trees: 1 },
      );
    const [a, b] = trees;
    const differ =
      topRule(a) !== topRule(b)
        ? `Tree 1 starts with ${topRule(a)}, tree 2 with ${topRule(b)}.`
        : 'Both start with the same rule, but group the pieces below it differently.';
    return t.finish(
      `Two parse trees: the grammar is ambiguous. ${differ} Tree 1 means ${grouping(a)}, tree 2 means ${grouping(b)}. Fix it by rewriting the grammar (one non-terminal per precedence level, like E → E + T) or with precedence rules in the parser generator.`,
      2,
      { trees: 2, 'tree 1': grouping(a), 'tree 2': grouping(b) },
    );
  },
};
