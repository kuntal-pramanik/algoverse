import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { forestPanel, TreeNode } from './forest';
import { GRAMMAR_HELP, grammarField, rulesPanel } from './first-follow';
import {
  END,
  EXPR_GRAMMAR,
  LrAction,
  LrKind,
  actionText,
  augment,
  itemText,
  lrStates,
  lrTable,
  parseGrammar,
  prodText,
  sentenceTokens,
} from './grammar';

const ASSIGN = 'S → L = R | R; L → * R | id; R → L';

const KIND_NAME: Readonly<Record<LrKind, string>> = { lr0: 'LR(0)', slr: 'SLR', lalr: 'LALR' };
const REDUCE_RULE: Readonly<Record<LrKind, string>> = {
  lr0: 'in every column',
  slr: 'only on the tokens in FOLLOW(A)',
  lalr: "only on the item's own look-ahead tokens",
};

export const LR_PARSING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'lr-parsing',
  legend: [
    { state: 'active', label: 'Current state / token' },
    { state: 'compare', label: 'Table cell used' },
    { state: 'new', label: 'Just built or reduced' },
    { state: 'removed', label: 'Conflict or error' },
  ],
  help:
    GRAMMAR_HELP +
    ' sN means "shift and go to state N", rN "reduce by rule N", a plain number in a non-terminal column is a GOTO. A cell with two actions is a conflict.',
  fields: [
    {
      id: 'kind',
      label: 'Table',
      kind: 'choice',
      default: 'slr',
      options: [
        { id: 'lr0', label: 'LR(0)' },
        { id: 'slr', label: 'SLR' },
        { id: 'lalr', label: 'LALR' },
      ],
    },
    grammarField(EXPR_GRAMMAR),
    { id: 'input', label: 'Input', kind: 'text', default: 'id + id * id' },
  ],
  examples: [
    { label: 'LR(0) is not enough', values: { kind: 'lr0' } },
    { label: 'SLR conflict', values: { kind: 'slr', grammar: ASSIGN, input: 'id = * id' } },
    { label: 'LALR solves it', values: { kind: 'lalr', grammar: ASSIGN, input: 'id = * id' } },
    { label: 'Syntax error', values: { input: 'id + * id' } },
  ],
  code: (v) => [
    'item sets: start with closure({ S′ → • S }); goto on every symbol after a dot',
    'ACTION: shift on a terminal after the dot',
    `ACTION: reduce A → α • ${REDUCE_RULE[(v['kind'] as LrKind) ?? 'slr'] ?? REDUCE_RULE.slr}`,
    'push state 0',
    'loop: s ← top state, a ← current token',
    '  shift t: push a and state t, read on',
    '  reduce A → α: pop |α| states, then push A and GOTO[top, A]',
    '  accept: done; empty cell: syntax error',
  ],
  random: (rand) => ({
    input: ['id + id * id', 'id * ( id + id )', '( id )', 'id * id', 'id + id + id'][
      Math.floor(rand() * 5)
    ],
  }),
  run: (v) => {
    const kind: LrKind = v['kind'] === 'lr0' || v['kind'] === 'lalr' ? v['kind'] : 'slr';
    const g = parseGrammar(v['grammar']);
    const aug = augment(g);
    const input = [...sentenceTokens(g, v['input']), END];
    if (input.length === 1) throw new InputError('Type an input sentence, e.g. id + id.');
    const states = lrStates(aug, kind);
    const actions = lrTable(aug, states, kind);
    const terms = [...g.terminals, END];
    const cols = [...terms, ...g.nts];

    let rows = 0;
    let row = -1;
    let cell: [number, string] | null = null;
    let bad = false;
    let rule = -1;
    const stack: { state: number; sym: string; tree: TreeNode | null }[] = [];
    let pos = 0;
    let ids = 0;
    let fresh: TreeNode['id'] | null = null;
    let parsing = false;

    const text = (s: number, c: string) => {
      if (g.nts.includes(c)) return states[s].goto.get(c)?.toString() ?? '';
      return (actions[s].get(c) ?? []).map(actionText).join('/');
    };
    const conflicts = actions.flatMap((r, s) =>
      [...r].filter(([, a]) => a.length > 1).map(([c, a]) => ({ s, c, a })),
    );
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'table', value: KIND_NAME[kind] },
        { label: 'states', value: rows },
      ],
      panels: [
        rulesPanel(
          aug,
          (p) => (p === rule ? 'active' : undefined),
          'rules (0 is the added start rule)',
        ),
        matrixPanel(
          'ACTION | GOTO',
          states.slice(0, rows).map((_, s) => cols.map((c) => text(s, c))),
          (r, c) => {
            if ((actions[r].get(cols[c])?.length ?? 0) > 1) return 'removed';
            if (cell && cell[0] === r && cell[1] === cols[c]) return bad ? 'removed' : 'compare';
            return r === row ? 'new' : undefined;
          },
          { rows: states.slice(0, rows).map((_, s) => String(s)), cols, cellSize: 46 },
        ),
        ...(parsing
          ? [
              {
                kind: 'cells' as const,
                label: 'stack: states (symbols below)',
                cells: stack.map((x, i): CellDatum => ({
                  id: i,
                  value: x.state,
                  caption: x.sym,
                  state: i === stack.length - 1 ? 'active' : 'default',
                })),
                size: 44,
              },
              {
                kind: 'cells' as const,
                label: 'input',
                cells: input.map((x, i): CellDatum => ({
                  id: i,
                  value: x,
                  state: i < pos ? 'visited' : i === pos ? (bad ? 'removed' : 'active') : 'default',
                })),
                pointers: [{ index: pos, label: 'a', tone: 'active' as const }],
                size: 44,
              },
              forestPanel(
                'parse trees on the stack',
                stack.map((x) => x.tree).filter((x): x is TreeNode => !!x),
                (n) => (n.id === fresh ? 'new' : undefined),
              ),
            ]
          : []),
      ],
    }));
    const vars = () => ({ state: stack.at(-1)?.state ?? row, a: input[pos] });

    t.snap(
      `Goal: parse bottom-up with an ${KIND_NAME[kind]} table. The parser shifts tokens onto a stack until the top matches the right side of a rule, then reduces it to the rule's left side. An item like E → E • + T marks how much of a rule is already on the stack; a state is a set of items.`,
      -1,
      vars(),
    );
    for (let s = 0; s < states.length; s++) {
      rows = s + 1;
      row = s;
      const kernel = states[s].items.filter((it) => it.dot > 0 || it.prod === 0);
      const added = states[s].items.length - kernel.length;
      const from = states.findIndex((st) => [...st.goto.values()].includes(s));
      const via = from >= 0 ? [...states[from].goto].find(([, to]) => to === s)![0] : '';
      const reduces = [...actions[s]].filter(([, a]) => a.some((x) => x.kind !== 'shift'));
      t.snap(
        `State ${s}${from >= 0 && s ? ` = goto(${from}, ${via})` : ''}: ${kernel.map((it) => itemText(aug, it)).join('; ')}${added ? `, plus ${plural(added, 'item')} from the closure` : ''}.${reduces.length ? ` A dot at the end means reduce – ${KIND_NAME[kind]} puts it ${REDUCE_RULE[kind]}.` : ''}`,
        s === 0 ? 0 : reduces.length ? 2 : 1,
        vars(),
      );
    }
    row = -1;
    if (conflicts.length) {
      bad = true;
      const c = conflicts[0];
      const kinds = c.a.map((a) => a.kind);
      const what = kinds.every((k) => k === 'reduce') ? 'reduce/reduce' : 'shift/reduce';
      return t.finish(
        `${plural(conflicts.length, 'conflict')} (red). In state ${c.s} on "${c.c}" the table says ${c.a.map(actionText).join(' and ')}: a ${what} conflict, so this grammar is not ${KIND_NAME[kind]}.${kind === 'lr0' ? ' SLR reduces only where FOLLOW allows, which often removes it.' : kind === 'slr' ? ' LALR uses exact look-aheads instead of FOLLOW and often removes it.' : ' The grammar may be ambiguous.'}`,
        2,
        { conflicts: conflicts.length },
      );
    }

    parsing = true;
    stack.push({ state: 0, sym: '', tree: null });
    t.snap('The table has no conflicts. Start parsing: push state 0.', 3, vars());
    for (let steps = 0; steps < 200; steps++) {
      const s = stack.at(-1)!.state;
      const a = input[pos];
      const act: LrAction | undefined = actions[s].get(a)?.[0];
      cell = [s, a];
      rule = -1;
      fresh = null;
      if (!act) {
        bad = true;
        const ok = terms.filter((x) => actions[s].has(x));
        return t.finish(
          `ACTION[${s}, ${a}] is empty: syntax error. In state ${s} the parser expects ${ok.join(' or ')}.`,
          7,
          { accepted: false },
        );
      }
      if (act.kind === 'accept') {
        return t.finish(
          `ACTION[${s}, $] = accept: the whole input reduced to ${g.start}. Each token was shifted once and every reduction is one table lookup – linear time.`,
          7,
          { accepted: true },
        );
      }
      if (act.kind === 'shift') {
        stack.push({ state: act.to, sym: a, tree: { id: ids++, label: a, kids: [] } });
        pos++;
        fresh = stack.at(-1)!.tree!.id;
        t.snap(
          `ACTION[${s}, ${a}] = s${act.to}: shift "${a}" and go to state ${act.to}.`,
          5,
          vars(),
        );
        continue;
      }
      const p = aug.prods[act.prod];
      rule = act.prod;
      const kids = stack.splice(stack.length - p.rhs.length, p.rhs.length).map((x) => x.tree!);
      const top = stack.at(-1)!.state;
      const to = states[top].goto.get(p.lhs)!;
      const tree = {
        id: ids++,
        label: p.lhs,
        kids: kids.length ? kids : [{ id: ids++, label: 'ε', kids: [] }],
      };
      stack.push({ state: to, sym: p.lhs, tree });
      fresh = tree.id;
      t.snap(
        `ACTION[${s}, ${a}] = r${act.prod}: the top of the stack is ${p.rhs.join(' ') || 'ε'}, reduce by ${prodText(p)}. Pop ${plural(p.rhs.length, 'state')}; state ${top} is on top, GOTO[${top}, ${p.lhs}] = ${to}.`,
        6,
        vars(),
      );
    }
    return t.finish('Stopped after 200 steps.', 7, { accepted: false });
  },
};
