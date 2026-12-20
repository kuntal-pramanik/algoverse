import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';
import { forestPanel, TreeNode } from './forest';
import { Expr, SAMPLE_PROGRAMS, Stmt, exprText, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, codePanel, prettyLines, programField, sourcePanel } from './program-view';
import { GenEvent, genTac, instrText, isTemp, runTac } from './tac';
import { exprTree } from './type-checking';

const PROGRAM = 'let a = 4;\nlet b = (a + 2) * (a - 1);\nif (b > 10) {\n  print b - a * 2;\n}';

/** The expression a statement computes, if any. */
export const exprOf = (s: Stmt): Expr | null =>
  s.k === 'let' || s.k === 'set' || s.k === 'print'
    ? s.e
    : s.k === 'if' || s.k === 'while'
      ? s.c
      : null;

export const stmtHead = (s: Stmt): string =>
  s.k === 'let' || s.k === 'set'
    ? `${s.k === 'let' ? 'let ' : ''}${s.name} = ${exprText(s.e)}`
    : s.k === 'print'
      ? `print ${exprText(s.e)}`
      : s.k === 'if' || s.k === 'while'
        ? `${s.k} (${exprText(s.c)})`
        : 'block';

export const THREE_ADDRESS_CODE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'three-address-code',
  legend: [
    { state: 'active', label: 'Current line / node' },
    { state: 'new', label: 'Just emitted' },
    { state: 'found', label: 'Value computed' },
  ],
  help: PROGRAM_HELP,
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'A loop', values: { program: oneLineProgram(SAMPLE_PROGRAMS[0]) } },
    { label: 'If and else', values: { program: oneLineProgram(SAMPLE_PROGRAMS[1]) } },
  ],
  code: () => [
    'expression: generate code for the operands first (children before parents)',
    '  an operator: dst = a op b, where dst is the variable or a new temporary',
    'print e: compute e, then print it',
    'if (c) A else B: compute c; ifFalse c goto Lelse; A; goto Lend; Lelse: B; Lend:',
    'while (c) A: Ltop: compute c; ifFalse c goto Lend; A; goto Ltop; Lend:',
    'done: a flat list – at most one operator per instruction',
  ],
  random: (rand) => ({
    program: oneLineProgram(SAMPLE_PROGRAMS[Math.floor(rand() * SAMPLE_PROGRAMS.length)]),
  }),
  run: (v) => {
    const program = parseProgram(v['program']);
    const lines = prettyLines(v['program']);
    const events: GenEvent[] = [];
    const code = genTac(program, (e) => events.push(e));

    let shown = 0;
    let event: GenEvent | null = null;
    const where = new Map<number, string>();
    const t = new SceneTracer(() => {
      const e = event ? exprOf(event.stmt) : null;
      const tree: TreeNode[] = e ? [exprTree(e, (x) => where.get(x.id))] : [];
      return {
        chips: [{ label: 'statement', value: event ? stmtHead(event.stmt) : '–' }],
        panels: [
          sourcePanel(lines, (l) => (event && l === event.stmt.line ? 'active' : undefined)),
          forestPanel('expression (temporaries below)', tree, (n) =>
            event?.node && n.id === String(event.node.id) ? 'active' : n.sub ? 'found' : undefined,
          ),
          codePanel('three-address code', code.slice(0, shown).map(instrText), (i) =>
            i === shown - 1 ? 'new' : undefined,
          ),
        ],
      };
    });
    const vars = () => ({
      instructions: shown,
      temporaries: new Set(
        code.slice(0, shown).flatMap((c) => ('dst' in c && isTemp(c.dst) ? [c.dst] : [])),
      ).size,
    });

    t.snap(
      'Goal: flatten the program into three-address code – simple instructions with at most one operator, like "t1 = a + 2". Nested expressions get temporary names t1, t2 …; if and while become conditional jumps to labels. This is the form most optimisations work on.',
      -1,
      vars(),
    );
    for (const ev of events) {
      event = ev;
      shown++;
      const i = ev.instr!;
      if (ev.node && 'dst' in i) where.set(ev.node.id, i.dst);
      const line =
        i.op === 'bin' || i.op === 'un' || i.op === 'copy'
          ? ev.node && (ev.node.k === 'bin' || ev.node.k === 'un')
            ? 1
            : 0
          : i.op === 'print'
            ? 2
            : ev.stmt.k === 'while'
              ? 4
              : 3;
      t.snap(
        `${instrText(i)}: ${ev.why}${ev.node && ev.node.k === 'bin' ? ` (${exprText(ev.node)})` : ''}.`,
        line,
        vars(),
      );
    }
    event = null;
    const run = runTac(code);
    return t.finish(
      `Done: ${plural(code.length, 'instruction')} with ${vars().temporaries ? plural(vars().temporaries, 'temporary', 'temporaries') : 'no temporaries'}. Running it prints ${run.output.length ? run.output.join(', ') : 'nothing'} – the same as the program.`,
      5,
      { instructions: code.length, output: run.output.join(' ') },
    );
  },
};
