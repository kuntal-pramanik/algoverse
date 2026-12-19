import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { CallTracker } from '../../../shared/player/calls';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { SceneTracer } from '../../../ui/scene-view/scene';
import { forestPanel, TreeNode } from './forest';
import { GRAMMAR_HELP, grammarField, oneLine, rulesPanel } from './first-follow';
import {
  END,
  EPSILON,
  EXPR_GRAMMAR,
  LL_GRAMMAR,
  firstOfSeq,
  isNt,
  leftRecursive,
  llTable,
  parseGrammar,
  prodText,
  sentenceTokens,
} from './grammar';

interface Growing {
  id: number;
  label: string;
  kids: Growing[];
}

/** Thrown inside the parser to unwind all calls at a syntax error. */
class SyntaxStop extends Error {}

export const RECURSIVE_DESCENT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'recursive-descent',
  legend: [
    { state: 'active', label: 'Current call / token' },
    { state: 'found', label: 'Matched' },
    { state: 'removed', label: 'Syntax error' },
  ],
  help:
    GRAMMAR_HELP +
    ' Every non-terminal becomes a function that calls the functions of the symbols in its rule. The call stack is shown next to the canvas.',
  fields: [
    grammarField(LL_GRAMMAR),
    { id: 'input', label: 'Input', kind: 'text', default: 'id + id * id' },
  ],
  examples: [
    { label: 'Brackets', values: { input: '( id + id ) * id' } },
    { label: 'Missing bracket', values: { input: '( id + id' } },
    { label: 'Left recursion loops', values: { grammar: oneLine(EXPR_GRAMMAR), input: 'id + id' } },
  ],
  code: () => [
    'parse(): call the function of the start symbol, then expect $',
    'A(): look at the next token',
    '  choose the rule of A whose FIRST contains it (or an ε-rule if it is in FOLLOW(A))',
    '  for each symbol of the rule: terminal → match it; non-terminal → call its function',
    'match(t): token = t → read on; otherwise a syntax error',
    '  return to the caller',
  ],
  random: (rand) => ({
    input: ['id + id * id', 'id * ( id + id )', '( id )', 'id * id', 'id + id + id'][
      Math.floor(rand() * 5)
    ],
  }),
  run: (v) => {
    const g = parseGrammar(v['grammar']);
    const input = [...sentenceTokens(g, v['input']), END];
    if (input.length === 1) throw new InputError('Type an input sentence, e.g. id + id.');
    const loops = leftRecursive(g);
    const { table, first } = llTable(g);

    let ids = 0;
    const roots: Growing[] = [];
    let pos = 0;
    let rule = -1;
    let bad = false;
    let current: number | null = null;
    const calls = new CallTracker();

    const t = new SceneTracer(() => {
      const freeze = (n: Growing): TreeNode => ({
        id: n.id,
        label: n.label,
        kids: n.kids.map(freeze),
      });
      return {
        chips: [{ label: 'call depth', value: calls.depth }],
        panels: [
          rulesPanel(g, (p) => (p === rule ? 'active' : undefined)),
          {
            kind: 'cells',
            label: 'input',
            cells: input.map((x, i): CellDatum => ({
              id: i,
              value: x,
              state: i < pos ? 'found' : i === pos ? (bad ? 'removed' : 'active') : 'default',
            })),
            pointers: [{ index: pos, label: 'next', tone: 'active' }],
            size: 44,
          },
          forestPanel('parse tree', roots.map(freeze), (n) =>
            n.id === current ? (bad ? 'removed' : 'active') : undefined,
          ),
        ],
      };
    });
    t.calls = calls;
    const vars = () => ({ next: input[pos], depth: calls.depth });

    t.snap(
      `Goal: parse "${input.slice(0, -1).join(' ')}" by hand-written functions, one per non-terminal. A function looks at the next token, picks the matching rule, and calls the functions of that rule's symbols in order – so the grammar becomes the program, and the call stack holds what is still expected.`,
      -1,
      vars(),
    );

    if (loops) {
      // show the endless descent a few levels deep, then stop
      const node: Growing = { id: ids++, label: loops, kids: [] };
      roots.push(node);
      let n = node;
      for (let depth = 1; depth <= 5; depth++) {
        calls.enter(`${loops}()`, loops);
        current = n.id;
        const p =
          g.prods.find((q) => q.lhs === n.label && q.rhs[0] === loops) ??
          g.prods.find((q) => q.lhs === n.label)!;
        rule = g.prods.indexOf(p);
        t.snap(
          `${n.label}() looks at "${input[pos]}" and takes ${prodText(p)}. Its first symbol is ${p.rhs[0]}, so it calls ${p.rhs[0]}() – without reading a single token.`,
          3,
          vars(),
        );
        const next: Growing = { id: ids++, label: p.rhs[0], kids: [] };
        n.kids = [next, ...p.rhs.slice(1).map((s) => ({ id: ids++, label: s, kids: [] }))];
        n = next;
      }
      bad = true;
      return t.finish(
        `${loops} is left-recursive: ${loops}() calls ${loops}() again before reading anything, so the calls never end (in a real program: a stack overflow). Recursive descent needs a grammar without left recursion – rewrite ${loops} → ${loops} … | … as a loop or with a helper rule.`,
        3,
        { 'left-recursive': loops },
      );
    }

    const fail = (msg: string): never => {
      bad = true;
      t.snap(msg, 4, vars());
      throw new SyntaxStop(msg);
    };
    const call = (nt: string, node: Growing): void => {
      calls.enter(`${nt}()`, nt);
      current = node.id;
      const a = input[pos];
      const cell = table.get(nt)!.get(a) ?? [];
      if (!cell.length) {
        rule = -1;
        const expected = [...table.get(nt)!.keys()];
        fail(
          `${nt}() sees "${a}", but no rule of ${nt} can start with it (it expects ${expected.join(' or ')}): syntax error.`,
        );
      }
      rule = cell[0];
      const p = g.prods[rule];
      const f = firstOfSeq(g, first, p.rhs);
      t.snap(
        p.rhs.length && !f.has(EPSILON)
          ? `${nt}() sees "${a}" and chooses ${prodText(p)}, because that rule can start with ${a}.`
          : `${nt}() sees "${a}". No rule of ${nt} starts with it, but ${a} may follow ${nt}, so ${nt} produces nothing: ${prodText(p)}.`,
        2,
        vars(),
      );
      node.kids = p.rhs.length
        ? p.rhs.map((s) => ({ id: ids++, label: s, kids: [] }))
        : [{ id: ids++, label: 'ε', kids: [] }];
      p.rhs.forEach((s, i) => {
        const kid = node.kids[i];
        if (isNt(g, s)) {
          rule = -1;
          call(s, kid);
          current = node.id;
          rule = g.prods.indexOf(p);
          return;
        }
        current = kid.id;
        if (input[pos] !== s)
          fail(`match(${s}): the next token is "${input[pos]}", not ${s}: syntax error.`);
        pos++;
        t.snap(`match(${s}): the next token is ${s} – read it and move on.`, 4, vars());
      });
      current = node.id;
      calls.exit(p.rhs.length ? p.rhs.join(' ') : 'ε');
      t.snap(`${nt}() has done its rule and returns to its caller.`, 5, vars());
    };

    const root: Growing = { id: ids++, label: g.start, kids: [] };
    roots.push(root);
    try {
      call(g.start, root);
    } catch (e) {
      if (!(e instanceof SyntaxStop)) throw e;
      return t.finish(
        `The parse stopped at token ${pos} ("${input[pos]}"). A real parser reports the line and what it expected.`,
        4,
        { accepted: false },
      );
    }
    current = null;
    rule = -1;
    if (input[pos] !== END) {
      bad = true;
      return t.finish(`${g.start}() returned, but "${input[pos]}" is left over: syntax error.`, 0, {
        accepted: false,
      });
    }
    return t.finish(
      `${g.start}() returned and the input is used up: accepted. The finished call tree is the parse tree; every token was looked at once.`,
      0,
      { accepted: true },
    );
  },
};
