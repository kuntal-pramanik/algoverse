import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { Marks, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { BINARY, ExprToken, applyOp, checkShape, exprTokens } from './expr';

export const SAMPLE_EXPRESSIONS: readonly string[] = [
  '3 + 4 * 2 - 1',
  '(1 + 2) * (3 + 4)',
  '2 ^ 3 ^ 2',
  '8 - 3 - 2',
  'a * (b + c) / d',
  '10 / (4 - 2) + 6 % 4',
  '(5 - 1) * 2 ^ 3',
];

export const SHUNTING_YARD: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'shunting-yard',
  legend: [
    { state: 'active', label: 'Current token' },
    { state: 'visited', label: 'Already read' },
    { state: 'compare', label: 'Compared with the new operator' },
    { state: 'new', label: 'Just moved' },
    { state: 'found', label: 'Result' },
  ],
  help: 'Numbers, names, + − * / % ^ and brackets. ^ (power) binds tightest and groups from the right; * / % bind tighter than + −. When all values are numbers, the postfix is also evaluated.',
  fields: [{ id: 'expr', label: 'Expression', kind: 'text', default: SAMPLE_EXPRESSIONS[0] }],
  examples: [
    { label: 'Brackets', values: { expr: '(1 + 2) * (3 + 4)' } },
    { label: 'Power groups to the right', values: { expr: '2 ^ 3 ^ 2' } },
    { label: 'Minus groups to the left', values: { expr: '8 - 3 - 2' } },
    { label: 'With names', values: { expr: 'a * (b + c) / d' } },
  ],
  code: () => [
    'for each token:',
    '  number or name → output',
    '  operator o: while the top of the stack binds tighter (or the same, and o groups left): pop it to the output',
    '  push o',
    '  "(" → push',
    '  ")" → pop to the output until "(", then drop both brackets',
    'at the end: pop every operator to the output',
    'evaluate: value → push; operator → pop two values, push the result',
  ],
  random: (rand) => ({
    expr: SAMPLE_EXPRESSIONS[Math.floor(rand() * SAMPLE_EXPRESSIONS.length)],
  }),
  run: (v) => {
    const tokens = exprTokens(v['expr']);
    checkShape(tokens);
    let opens = 0;
    for (const tk of tokens) {
      opens += tk.kind === '(' ? 1 : tk.kind === ')' ? -1 : 0;
      if (opens < 0) throw new InputError('There is a ")" without a matching "(".');
    }
    if (opens > 0) throw new InputError('A "(" is never closed.');

    let at = -1;
    const stack: string[] = [];
    const output: string[] = [];
    const values: (number | string)[] = [];
    let stackMarks: Marks = {};
    let outMarks: Marks = {};
    let valueMarks: Marks = {};
    let evaluating = false;
    const show = (tk: ExprToken) => tk.text;
    const t = new SceneTracer(() => ({
      chips: [{ label: 'output', value: output.join(' ') || '–' }],
      panels: [
        cellsPanel(
          'input',
          tokens.map(show),
          Object.fromEntries(
            tokens.map((_, i) => [
              i,
              i === at ? 'active' : i < at || at === -2 ? 'visited' : undefined,
            ]),
          ),
        ),
        cellsPanel(
          'operator stack (top on the right)',
          stack,
          stackMarks,
          stack.length ? [{ index: stack.length - 1, label: 'top', tone: 'active' }] : [],
        ),
        cellsPanel('output (postfix)', output, evaluating ? {} : outMarks),
        ...(evaluating
          ? [
              cellsPanel(
                'value stack',
                values,
                valueMarks,
                values.length ? [{ index: values.length - 1, label: 'top', tone: 'active' }] : [],
              ),
            ]
          : []),
      ],
    }));
    const vars = () => ({ stack: stack.join(' ') || '–', output: output.length });
    const describeOp = (o: string) =>
      `${o} (level ${BINARY[o].prec}${BINARY[o].right ? ', groups right' : ''})`;

    t.snap(
      'Goal: rewrite the expression in postfix order, where every operator comes right after its two values. Then no brackets or precedence rules are needed any more – a stack is enough to evaluate it. Values go straight to the output; operators wait on a stack until no stronger operator can follow.',
      0,
      vars(),
    );
    for (let i = 0; i < tokens.length; i++) {
      at = i;
      stackMarks = {};
      const tk = tokens[i];
      if (tk.kind === 'num' || tk.kind === 'name') {
        output.push(tk.text);
        outMarks = { [output.length - 1]: 'new' };
        t.snap(`"${tk.text}" is a value: it goes straight to the output.`, 1, vars());
        continue;
      }
      if (tk.kind === '(') {
        stack.push('(');
        stackMarks = { [stack.length - 1]: 'new' };
        outMarks = {};
        t.snap(
          '"(" is pushed. It works as a wall: nothing below it is popped until its ")" comes.',
          4,
          vars(),
        );
        continue;
      }
      if (tk.kind === ')') {
        while (stack.at(-1) !== '(') {
          const o = stack.pop()!;
          output.push(o);
          outMarks = { [output.length - 1]: 'new' };
          t.snap(`")" closes the group: pop "${o}" to the output.`, 5, vars());
        }
        stack.pop();
        outMarks = {};
        t.snap(
          'Reached the "(": drop both brackets. Everything inside the group is in the output now.',
          5,
          vars(),
        );
        continue;
      }
      const o = tk.text;
      outMarks = {};
      for (;;) {
        const top = stack.at(-1);
        if (top === undefined || top === '(') {
          t.snap(
            top
              ? `"${o}": the top of the stack is "(", so nothing can be popped.`
              : `"${o}": the stack is empty, so nothing waits that could be popped.`,
            2,
            vars(),
          );
          break;
        }
        const a = BINARY[top];
        const b = BINARY[o];
        const pops = a.prec > b.prec || (a.prec === b.prec && !b.right);
        stackMarks = { [stack.length - 1]: 'compare' };
        const why =
          a.prec > b.prec
            ? `"${top}" binds tighter than "${o}"`
            : a.prec < b.prec
              ? `"${top}" binds less tightly than "${o}"`
              : b.right
                ? `"${top}" and "${o}" bind the same, and ${o} groups to the right`
                : `"${top}" and "${o}" bind the same, and they group to the left`;
        if (!pops) {
          t.snap(
            `Compare ${describeOp(o)} with the top "${top}": ${why}, so "${top}" stays.`,
            2,
            vars(),
          );
          break;
        }
        t.snap(
          `Compare ${describeOp(o)} with the top "${top}": ${why}, so "${top}" must be done first.`,
          2,
          vars(),
        );
        output.push(stack.pop()!);
        stackMarks = {};
        outMarks = { [output.length - 1]: 'new' };
        t.snap(`Pop "${top}" to the output.`, 2, vars());
        outMarks = {};
      }
      stack.push(o);
      stackMarks = { [stack.length - 1]: 'new' };
      t.snap(`Push "${o}": it waits for its right-hand value.`, 3, vars());
    }
    at = -2;
    stackMarks = {};
    while (stack.length) {
      const o = stack.pop()!;
      output.push(o);
      outMarks = { [output.length - 1]: 'new' };
      t.snap(`The input is used up: pop "${o}" to the output.`, 6, vars());
    }
    outMarks = Object.fromEntries(output.map((_, i) => [i, 'found']));
    const postfix = output.join(' ');
    if (tokens.some((tk) => tk.kind === 'name'))
      return t.finish(
        `Postfix: ${postfix}. Every token was moved at most twice, so the work is O(n). With numbers instead of names, the next step would evaluate it with one value stack.`,
        6,
        { postfix },
      );

    evaluating = true;
    t.snap(`Postfix: ${postfix}. Now evaluate it from left to right with a stack of values.`, 7, {
      postfix,
    });
    for (const x of output) {
      if (x in BINARY) {
        const b = values.pop() as number;
        const a = values.pop() as number;
        const r = applyOp(x, a, b);
        if (r === null || !Number.isSafeInteger(r)) {
          values.push('?');
          valueMarks = { [values.length - 1]: 'removed' };
          return t.finish(
            `${a} ${x} ${b} cannot be calculated here (${x === '^' ? 'the result is too large' : 'division by zero'}). The postfix form is still correct: ${postfix}.`,
            7,
            { postfix },
          );
        }
        values.push(r);
        valueMarks = { [values.length - 1]: 'new' };
        t.snap(`"${x}": pop ${b} and ${a}, push ${a} ${x} ${b} = ${r}.`, 7, {
          values: values.join(' '),
        });
      } else {
        values.push(Number(x));
        valueMarks = { [values.length - 1]: 'new' };
        t.snap(`${x} is a value: push it.`, 7, { values: values.join(' ') });
      }
    }
    valueMarks = { 0: 'found' };
    return t.finish(
      `The value is ${values[0]}. Shunting yard needed one pass with ${plural(tokens.length, 'token')}, and evaluating the postfix another – both O(n), and no brackets were needed in the end.`,
      7,
      { postfix, value: values[0] },
    );
  },
};
