import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { forestPanel, TreeNode } from './forest';
import { GRAMMAR_HELP, grammarField, oneLine, rulesPanel } from './first-follow';
import {
  END,
  EXPR_GRAMMAR,
  LL_GRAMMAR,
  isNt,
  llTable,
  parseGrammar,
  prodText,
  sentenceTokens,
} from './grammar';

/** A tree node that is still being filled in. */
interface Growing {
  id: number;
  label: string;
  kids: Growing[];
}

export const LL1_PARSING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'll1-parsing',
  legend: [
    { state: 'active', label: 'Top of stack / current token' },
    { state: 'compare', label: 'Table cell looked up' },
    { state: 'found', label: 'Matched' },
    { state: 'removed', label: 'Conflict or error' },
  ],
  help:
    GRAMMAR_HELP +
    ' The input is a sentence made of the terminals, e.g. id + id * id. A cell with two rule numbers is a conflict: the grammar is not LL(1).',
  fields: [
    grammarField(LL_GRAMMAR),
    { id: 'input', label: 'Input', kind: 'text', default: 'id + id * id' },
  ],
  examples: [
    { label: 'Brackets', values: { input: '( id + id ) * id' } },
    { label: 'Syntax error', values: { input: 'id + * id' } },
    {
      label: 'Left recursion: conflicts',
      values: { grammar: oneLine(EXPR_GRAMMAR), input: 'id + id' },
    },
  ],
  code: () => [
    'push $, then the start symbol',
    'loop: X ← top of the stack, a ← current token',
    '  X is a terminal: X = a → pop it and read on; otherwise a syntax error',
    '  X is a non-terminal: look up table[X, a]',
    '    empty cell: syntax error',
    '    rule X → Y1 … Yk: pop X, push Yk … Y1 (Y1 on top)',
    '  X = $ and a = $: accept',
  ],
  random: (rand) => ({
    input: ['id + id * id', 'id * ( id + id )', '( id )', 'id * id * id', 'id + id + id'][
      Math.floor(rand() * 5)
    ],
  }),
  run: (v) => {
    const g = parseGrammar(v['grammar']);
    const input = [...sentenceTokens(g, v['input']), END];
    if (input.length === 1) throw new InputError('Type an input sentence, e.g. id + id.');
    const { table } = llTable(g);
    const cols = [...g.terminals, END];
    const conflicts = g.nts.flatMap((n) =>
      cols.filter((c) => (table.get(n)!.get(c)?.length ?? 0) > 1).map((c) => [n, c] as const),
    );

    let ids = 0;
    const root: Growing = { id: ids++, label: g.start, kids: [] };
    const stack: { sym: string; node: Growing | null }[] = [];
    let pos = 0;
    let look: [string, string] | null = null;
    let bad = false;
    let rule = -1;
    let matched: number | null = null;
    let showTree = false;

    const t = new SceneTracer(() => {
      const freeze = (n: Growing): TreeNode => ({
        id: n.id,
        label: n.label,
        kids: n.kids.map(freeze),
      });
      const top = stack.at(-1)?.node?.id;
      return {
        chips: [{ label: 'steps', value: steps }],
        panels: [
          matrixPanel(
            'LL(1) table (rule numbers)',
            g.nts.map((n) => cols.map((c) => (table.get(n)!.get(c) ?? []).join(','))),
            (r, c) => {
              const cell = table.get(g.nts[r])!.get(cols[c]) ?? [];
              if (cell.length > 1) return 'removed';
              if (look && look[0] === g.nts[r] && look[1] === cols[c])
                return bad ? 'removed' : 'compare';
              return undefined;
            },
            { rows: [...g.nts], cols, cellSize: 40 },
          ),
          rulesPanel(g, (p) => (p === rule ? 'active' : undefined)),
          {
            kind: 'cells',
            label: 'stack (top on the right)',
            cells: stack.map((s, i): CellDatum => ({
              id: i,
              value: s.sym,
              state: i === stack.length - 1 ? (bad ? 'removed' : 'active') : 'default',
            })),
            size: 44,
          },
          {
            kind: 'cells',
            label: 'input',
            cells: input.map((x, i): CellDatum => ({
              id: i,
              value: x,
              state: i < pos ? 'found' : i === pos ? (bad ? 'removed' : 'active') : 'default',
            })),
            pointers: [{ index: pos, label: 'a', tone: 'active' }],
            size: 44,
          },
          ...(showTree
            ? [
                forestPanel('parse tree', [freeze(root)], (n) =>
                  n.id === top ? 'active' : n.id === matched ? 'found' : undefined,
                ),
              ]
            : []),
        ],
      };
    });
    let steps = 0;
    const vars = () => ({ X: stack.at(-1)?.sym ?? '–', a: input[pos] ?? '–', steps });

    t.snap(
      `Goal: check whether "${input.slice(0, -1).join(' ')}" fits the grammar, building its parse tree from the top. A predictive parser keeps the symbols it still expects on a stack; one look at the next token and one table lookup decide every step – no guessing, no going back.`,
      -1,
      vars(),
    );
    t.snap(
      `First the table: rule A → α goes into row A under every token that can start α (its FIRST set); if α can be empty, also under every token in FOLLOW(A). ${conflicts.length ? 'Some cells get two rules.' : 'Every cell holds at most one rule, so the grammar is LL(1).'}`,
      -1,
      vars(),
    );
    if (conflicts.length) {
      bad = true;
      return t.finish(
        `The table has ${plural(conflicts.length, 'conflict')} (red): for ${conflicts.map(([n, c]) => `${n} on ${c}`).join(', ')} two rules fit, so one token of look-ahead cannot decide. The grammar is not LL(1)${g.prods.some((p) => p.rhs[0] === p.lhs) ? ' – left recursion such as ' + prodText(g.prods.find((p) => p.rhs[0] === p.lhs)!) + " always causes this. Rewrite it with a helper rule, as in E → T E'" : ''}.`,
        3,
        { conflicts: conflicts.length },
      );
    }
    stack.push({ sym: END, node: null }, { sym: g.start, node: root });
    showTree = true;
    t.snap(`Push $ (the bottom) and the start symbol ${g.start}.`, 0, vars());
    for (;;) {
      if (steps > 200) return t.finish('Stopped after 200 steps.', 1, vars());
      steps++;
      const { sym: x, node } = stack.at(-1)!;
      const a = input[pos];
      rule = -1;
      look = null;
      matched = null;
      if (x === END) {
        if (a === END) {
          stack.pop();
          return t.finish(
            `Stack and input are both at $: the input is accepted. ${plural(steps, 'step')}, each decided by one table lookup – linear time.`,
            6,
            { accepted: true, steps },
          );
        }
        bad = true;
        return t.finish(
          `The stack is empty but "${a}" is still there: syntax error, the sentence is too long.`,
          6,
          { accepted: false, steps },
        );
      }
      if (!isNt(g, x)) {
        if (x === a) {
          stack.pop();
          pos++;
          matched = node!.id;
          t.snap(`Top ${x} is a terminal and equals the token: pop it and read on.`, 2, vars());
          continue;
        }
        bad = true;
        return t.finish(
          `Top ${x} is a terminal, but the token is "${a}": syntax error – the parser expected ${x} here.`,
          2,
          { accepted: false, steps },
        );
      }
      look = [x, a];
      const cell = table.get(x)!.get(a);
      if (!cell?.length) {
        bad = true;
        const expected = cols.filter((c) => table.get(x)!.get(c)?.length);
        return t.finish(
          `table[${x}, ${a}] is empty: syntax error. At this point ${x} must start with ${expected.join(' or ')}.`,
          4,
          { accepted: false, steps },
        );
      }
      rule = cell[0];
      const p = g.prods[rule];
      t.snap(
        `Top ${x} is a non-terminal; the token is ${a}. table[${x}, ${a}] = rule ${rule}: ${prodText(p)}.`,
        3,
        vars(),
      );
      stack.pop();
      const kids = p.rhs.length
        ? p.rhs.map((s) => ({ id: ids++, label: s, kids: [] }))
        : [{ id: ids++, label: 'ε', kids: [] }];
      node!.kids = kids;
      for (let i = p.rhs.length - 1; i >= 0; i--) stack.push({ sym: p.rhs[i], node: kids[i] });
      t.snap(
        p.rhs.length
          ? `Replace ${x} by ${p.rhs.join(' ')}, pushed backwards so that ${p.rhs[0]} is on top. In the tree, ${x} gets its children.`
          : `${x} → ε: just pop ${x}. It produces nothing here, because "${a}" can follow it.`,
        5,
        vars(),
      );
    }
  },
};
