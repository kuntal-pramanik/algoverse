import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { SceneTracer } from '../../../ui/scene-view/scene';
import { ExprToken, checkShape, exprTokens } from './expr';
import { forestPanel, TreeNode } from './forest';

interface Mut {
  id: number;
  label: string;
  kids: Mut[];
}

/** Parse tree of an expression for E → E + T | T, T → T * F | F, F → ( E ) | value. */
export function parseTreeOf(tokens: readonly ExprToken[]): Mut {
  let i = 0;
  let id = 0;
  const node = (label: string, kids: Mut[] = []): Mut => ({ id: id++, label, kids });
  const leaf = () => node(tokens[i++].text);
  const e = (): Mut => {
    let left = node('E', [t()]);
    while (tokens[i]?.text === '+' || tokens[i]?.text === '-')
      left = node('E', [left, leaf(), t()]);
    return left;
  };
  const t = (): Mut => {
    let left = node('T', [f()]);
    while (['*', '/', '%'].includes(tokens[i]?.text ?? '')) left = node('T', [left, leaf(), f()]);
    return left;
  };
  const f = (): Mut => {
    if (tokens[i].kind === '(') {
      const open = leaf();
      const inner = e();
      return node('F', [open, inner, leaf()]);
    }
    return node('F', [leaf()]);
  };
  return e();
}

const count = (n: Mut): number => 1 + n.kids.reduce((s, k) => s + count(k), 0);
const freeze = (n: Mut): TreeNode => ({ id: n.id, label: n.label, kids: n.kids.map(freeze) });

const SAMPLES = ['1 + 2 * 3', '(a + b) * c', 'x - y - z', '2 * (3 + 4) - 5', 'n % 10 + 1'];

export const SYNTAX_TREE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'syntax-tree',
  legend: [
    { state: 'active', label: 'Being simplified' },
    { state: 'new', label: 'Operator node of the AST' },
    { state: 'visited', label: 'Token' },
  ],
  help: 'An expression with numbers, names, + − * / % and brackets. Its parse tree follows the grammar E → E + T | T, T → T * F | F, F → ( E ) | number | name.',
  fields: [{ id: 'expr', label: 'Expression', kind: 'text', default: SAMPLES[0] }],
  examples: [
    { label: 'Brackets disappear', values: { expr: '(a + b) * c' } },
    { label: 'Left grouping', values: { expr: 'x - y - z' } },
  ],
  code: () => [
    'parse tree: every rule used is a node, every token a leaf',
    'walk the tree bottom-up:',
    '  a node with one child (E → T, T → F, F → value): replace it by its child',
    '  F → ( E ): the brackets have done their job – replace F by E',
    '  E → E op T: becomes one operator node op with the two sides as children',
    'what is left is the abstract syntax tree (AST)',
  ],
  random: (rand) => ({ expr: SAMPLES[Math.floor(rand() * SAMPLES.length)] }),
  run: (v) => {
    const tokens = exprTokens(v['expr']);
    if (tokens.some((x) => x.text === '^'))
      throw new InputError('Leave out ^ here: the grammar has + − * / % and brackets.');
    checkShape(tokens);
    let depth = 0;
    for (const tk of tokens) {
      depth += tk.kind === '(' ? 1 : tk.kind === ')' ? -1 : 0;
      if (depth < 0) throw new InputError('There is a ")" without a matching "(".');
    }
    if (depth) throw new InputError('A "(" is never closed.');

    const root = { ref: parseTreeOf(tokens) };
    const before = count(root.ref);
    let focus: number | null = null;
    const ops = new Set<number>();
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'nodes', value: count(root.ref) },
        { label: 'parse tree had', value: before },
      ],
      panels: [
        forestPanel('tree', [freeze(root.ref)], (n) =>
          n.id === focus
            ? 'active'
            : ops.has(n.id as number)
              ? 'new'
              : n.kids.length
                ? undefined
                : 'visited',
        ),
      ],
    }));
    t.snap(
      'Goal: turn the parse tree into an abstract syntax tree (AST). The parse tree records every grammar rule that was used – helper levels like E → T → F, brackets and all. Later stages only need the operators and their operands, so the AST keeps just those.',
      -1,
      { nodes: before },
    );
    t.snap(
      `This is the parse tree of "${tokens.map((x) => x.text).join(' ')}": ${before} nodes. Every token is a leaf; the leaves read from left to right give back the text.`,
      0,
      { nodes: before },
    );

    /** Simplifies bottom-up; `set` puts the replacement into the parent, so the drawing follows. */
    const visit = (n: Mut, set: (m: Mut) => void): void => {
      n.kids.forEach((k, i) =>
        visit(k, (m) => {
          n.kids[i] = m;
        }),
      );
      if (n.kids.length && !ops.has(n.id)) set(simplifyNode(n));
    };
    const simplifyNode = (n: Mut): Mut => {
      focus = n.id;
      if (n.kids.length === 1) {
        const kid = n.kids[0];
        t.snap(
          `${n.label} has a single child ${kid.label}: the node only records which rule was used, so ${kid.label} takes its place.`,
          2,
          { nodes: count(root.ref) },
        );
        return kid;
      }
      if (n.kids[0].label === '(') {
        t.snap(
          'F → ( … ): the brackets only made sure the inside is grouped. The tree shows that grouping by its shape, so the brackets go and the inside takes the place of F.',
          3,
          { nodes: count(root.ref) },
        );
        return n.kids[1];
      }
      const [left, op, right] = n.kids;
      t.snap(
        `${n.label} → ${n.label} ${op.label} ${right.label === 'F' || right.label === 'T' ? right.label : '…'}: the operator ${op.label} becomes the node itself, with the left and the right side as its two children.`,
        4,
        { nodes: count(root.ref) },
      );
      n.label = op.label;
      n.kids = [left, right];
      ops.add(n.id);
      return n;
    };
    visit(root.ref, (m) => (root.ref = m));
    focus = null;
    const after = count(root.ref);
    return t.finish(
      `The AST has ${after} nodes instead of ${before}: only operators and values are left. Type checking, optimisation and code generation all work on this tree.`,
      5,
      { 'parse tree': before, AST: after },
    );
  },
};
