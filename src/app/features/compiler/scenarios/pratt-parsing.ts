import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { CallTracker } from '../../../shared/player/calls';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { SceneTracer, matrixPanel } from '../../../ui/scene-view/scene';
import { ExprToken, checkShape, exprTokens } from './expr';
import { forestPanel, TreeNode } from './forest';

/** Left and right binding power of each infix operator; prefix minus binds with 5 to its right. */
export const BP: Readonly<Record<string, readonly [number, number]>> = {
  '+': [1, 2],
  '-': [1, 2],
  '*': [3, 4],
  '/': [3, 4],
  '%': [3, 4],
  '^': [8, 7],
};
export const PREFIX_BP = 5;

/** Expression tree as nested text, e.g. (1 + (2 * 3)). */
export function bracketed(n: TreeNode): string {
  if (!n.kids.length) return n.label;
  if (n.kids.length === 1) return `(${n.label === 'neg' ? '-' : n.label}${bracketed(n.kids[0])})`;
  return `(${bracketed(n.kids[0])} ${n.label} ${bracketed(n.kids[1])})`;
}

/** Pratt parse without steps (for checks). */
export function prattParse(tokens: readonly ExprToken[]): TreeNode {
  let i = 0;
  let id = 0;
  const expr = (min: number): TreeNode => {
    const t = tokens[i++];
    let lhs: TreeNode;
    if (t.kind === '(') {
      lhs = expr(0);
      i++;
    } else if (t.text === 'neg') lhs = { id: id++, label: 'neg', kids: [expr(PREFIX_BP)] };
    else lhs = { id: id++, label: t.text, kids: [] };
    for (;;) {
      const op = tokens[i];
      if (!op || op.kind !== 'op') break;
      const [l, r] = BP[op.text];
      if (l < min) break;
      i++;
      lhs = { id: id++, label: op.text, kids: [lhs, expr(r)] };
    }
    return lhs;
  };
  return expr(0);
}

const SAMPLES = [
  '1 + 2 * 3 - 4',
  '-2 ^ 2',
  '2 ^ 3 ^ 2',
  'a * (b + c) - -d',
  '8 - 3 - 2',
  '-x * y + 1',
];

export const PRATT_PARSING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'pratt-parsing',
  legend: [
    { state: 'active', label: 'Current token / piece' },
    { state: 'compare', label: 'Binding powers compared' },
    { state: 'new', label: 'Just combined' },
    { state: 'found', label: 'Read' },
  ],
  help: 'Numbers, names, + − * / % ^, brackets and a minus sign in front of a value. Each operator has a left and a right binding power; the higher one wins the value between two operators.',
  fields: [{ id: 'expr', label: 'Expression', kind: 'text', default: SAMPLES[0] }],
  examples: [
    { label: 'Minus in front, power', values: { expr: '-2 ^ 2' } },
    { label: 'Power groups right', values: { expr: '2 ^ 3 ^ 2' } },
    { label: 'Minus groups left', values: { expr: '8 - 3 - 2' } },
    { label: 'Brackets', values: { expr: 'a * (b + c) - -d' } },
  ],
  code: () => [
    'expr(min): read a value – a number or name, "(" expr(0) ")", or "-" expr(5)',
    '  loop: op ← next token; stop at the end or at ")"',
    '    (left, right) ← binding powers of op',
    '    if left < min: stop – op belongs to a caller',
    '    read op; rhs ← expr(right)',
    '    lhs ← (lhs op rhs)',
    '  return lhs',
  ],
  random: (rand) => ({ expr: SAMPLES[Math.floor(rand() * SAMPLES.length)] }),
  run: (v) => {
    const tokens = exprTokens(v['expr'], true);
    checkShape(tokens);
    let depth = 0;
    for (const tk of tokens) {
      depth += tk.kind === '(' ? 1 : tk.kind === ')' ? -1 : 0;
      if (depth < 0) throw new InputError('There is a ")" without a matching "(".');
    }
    if (depth) throw new InputError('A "(" is never closed.');

    let i = 0;
    let ids = 0;
    const calls = new CallTracker();
    /** The left-hand side of every running call, outermost first. */
    const pieces: (TreeNode | null)[] = [];
    let fresh: TreeNode['id'] | null = null;
    let op: string | null = null;
    const t = new SceneTracer(() => ({
      chips: [{ label: 'call depth', value: calls.depth }],
      panels: [
        {
          kind: 'cells',
          label: 'tokens',
          cells: tokens.map((tk, k): CellDatum => ({
            id: k,
            value: tk.text === 'neg' ? '−' : tk.text,
            state: k < i ? 'found' : k === i ? 'active' : 'default',
          })),
          pointers: i < tokens.length ? [{ index: i, label: 'next', tone: 'active' }] : [],
          size: 40,
        },
        matrixPanel(
          'binding powers',
          [...Object.entries(BP).map(([, [l, r]]) => [l, r]), ['–', PREFIX_BP]],
          (r) => {
            const keys = [...Object.keys(BP), 'neg'];
            return keys[r] === op ? 'compare' : undefined;
          },
          { rows: [...Object.keys(BP), '− (prefix)'], cols: ['left', 'right'], cellSize: 52 },
        ),
        forestPanel(
          'pieces of the tree (one per running call)',
          pieces.filter((p): p is TreeNode => !!p),
          (n) => (n.id === fresh ? 'new' : undefined),
        ),
      ],
    }));
    t.calls = calls;
    const vars = (min: number) => ({ min, next: tokens[i]?.text ?? 'end' });

    t.snap(
      'Goal: build the syntax tree of the expression with a Pratt parser. One small loop handles every operator: an operator takes the value on its left only if it binds tighter than the operator that is waiting for that value. Binding powers replace the levels of a grammar.',
      -1,
      vars(0),
    );
    const expr = (min: number): TreeNode => {
      calls.enter(`expr(${min})`, String(min));
      const level = pieces.push(null) - 1;
      const tk = tokens[i++];
      let lhs: TreeNode;
      op = null;
      if (tk.kind === '(') {
        t.snap(
          `expr(${min}) reads "(": everything up to ")" is parsed by a fresh expr(0), as if it were alone.`,
          0,
          vars(min),
        );
        lhs = expr(0);
        i++;
        op = null;
        t.snap(`")" closes the bracket; the group is one value for expr(${min}).`, 0, vars(min));
      } else if (tk.text === 'neg') {
        op = 'neg';
        t.snap(
          `expr(${min}) reads a minus in front of a value. It takes the value on its right with power ${PREFIX_BP}: expr(${PREFIX_BP}).`,
          0,
          vars(min),
        );
        const inner = expr(PREFIX_BP);
        lhs = { id: ids++, label: 'neg', kids: [inner] };
        fresh = lhs.id;
      } else {
        lhs = { id: ids++, label: tk.text, kids: [] };
        fresh = lhs.id;
      }
      pieces[level] = lhs;
      t.snap(`expr(${min}) has the value ${bracketed(lhs)} on its left.`, 0, vars(min));
      for (;;) {
        const next = tokens[i];
        if (!next || next.kind !== 'op') {
          op = null;
          t.snap(
            `The next token is ${next ? '")"' : 'the end'}: nothing more to add here.`,
            1,
            vars(min),
          );
          break;
        }
        op = next.text;
        const [l, r] = BP[next.text];
        if (l < min) {
          t.snap(
            `"${op}" has left power ${l} < ${min}: it binds less tightly than the operator waiting in the caller, so ${bracketed(lhs)} goes back up and "${op}" is handled there.`,
            3,
            vars(min),
          );
          break;
        }
        t.snap(
          `"${op}" has left power ${l} ≥ ${min}: it takes ${bracketed(lhs)} as its left side. Its right side is parsed by expr(${r})${l > r ? ' – the lower right power lets the same operator win again, so it groups to the right' : ''}.`,
          4,
          vars(min),
        );
        i++;
        const name = op;
        const rhs = expr(r);
        lhs = { id: ids++, label: name, kids: [lhs, rhs] };
        pieces[level] = lhs;
        fresh = lhs.id;
        op = null;
        t.snap(`Combine: ${bracketed(lhs)}.`, 5, vars(min));
      }
      pieces.pop();
      calls.exit(bracketed(lhs));
      return lhs;
    };
    const tree = expr(0);
    pieces.push(tree);
    fresh = null;
    op = null;
    return t.finish(
      `The tree is ${bracketed(tree)}. The parser read every token once, and the binding powers alone decided precedence and grouping.`,
      6,
      { tree: bracketed(tree) },
    );
  },
};
