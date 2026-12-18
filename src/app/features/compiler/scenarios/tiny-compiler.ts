import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { ScenePanel, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { Op, execute, opText } from './bytecode';
import { optimise } from './constant-folding';
import { TreeNode, forestPanel } from './forest';
import { significant } from './lexer';
import {
  Expr,
  SAMPLE_PROGRAMS,
  Stmt,
  exprNodes,
  oneLineProgram,
  parseProgram,
  sourceText,
} from './mini';
import { PROGRAM_HELP, codePanel, programField, prettyLines, sourcePanel } from './program-view';
import { Instr, genTac, instrText } from './tac';
import { Type, exprTree, typeOf } from './type-checking';

const PROGRAM =
  'let n = 4;\nlet scale = 2 * 3;\nlet total = 0;\nwhile (n > 0) {\n  total = total + n * scale;\n  n = n - 1;\n}\nprint total;';

/** Short names fit the boxes; the full name of each stage is in the pseudocode. */
const STAGES = ['text', 'tokens', 'tree', 'check', 'TAC', 'opt', 'bytes', 'run'];

/** Scope and type errors of a program: empty when it is fine. */
export function check(program: readonly Stmt[]): string[] {
  const errors: string[] = [];
  const scopes: Map<string, Type>[] = [new Map()];
  const lookup = (n: string) =>
    scopes
      .map((s) => s.get(n))
      .reverse()
      .find((t) => t);
  const typeOfExpr = (e: Expr, line: number): Type => {
    const types = new Map<number, Type>();
    for (const n of exprNodes(e)) {
      const kids = n.k === 'bin' ? [n.l, n.r] : n.k === 'un' ? [n.e] : [];
      const r = typeOf(
        n,
        kids.map((k) => types.get(k.id)!),
        lookup,
      );
      if (r.error) errors.push(`Line ${line}: ${r.why}.`);
      types.set(n.id, r.type);
    }
    return types.get(e.id)!;
  };
  const block = (stmts: readonly Stmt[]) => {
    scopes.push(new Map());
    walk(stmts);
    scopes.pop();
  };
  const walk = (stmts: readonly Stmt[]) => {
    for (const s of stmts) {
      if (s.k === 'let') {
        const t = typeOfExpr(s.e, s.line);
        if (scopes.at(-1)!.has(s.name))
          errors.push(`Line ${s.line}: ${s.name} is already declared in this scope.`);
        scopes.at(-1)!.set(s.name, t);
      } else if (s.k === 'set') {
        const t = typeOfExpr(s.e, s.line);
        const want = lookup(s.name);
        if (!want) errors.push(`Line ${s.line}: ${s.name} is not declared.`);
        else if (t !== 'error' && want !== 'error' && t !== want)
          errors.push(`Line ${s.line}: ${s.name} is ${want}, but gets ${t}.`);
      } else if (s.k === 'print') typeOfExpr(s.e, s.line);
      else if (s.k === 'if' || s.k === 'while') {
        const t = typeOfExpr(s.c, s.line);
        if (t !== 'bool' && t !== 'error')
          errors.push(`Line ${s.line}: the condition must be bool, not ${t}.`);
        if (s.k === 'if') {
          block(s.then);
          if (s.else) block(s.else);
        } else block(s.body);
      } else block(s.body);
    }
  };
  walk(program);
  return errors;
}

/** Stack-machine code for three-address code: operands are pushed, results stored. */
export function lower(code: readonly Instr[]): Op[] {
  const out: Op[] = [];
  const labels = new Map<string, number>();
  const fix: { at: number; label: string }[] = [];
  const push = (a: string) =>
    out.push(/^-?\d+$/.test(a) ? { op: 'PUSH', n: Number(a) } : { op: 'LOAD', name: a });
  for (const c of code) {
    switch (c.op) {
      case 'label':
        labels.set(c.name, out.length);
        break;
      case 'copy':
        push(c.a);
        out.push({ op: 'STORE', name: c.dst });
        break;
      case 'bin':
        push(c.a);
        push(c.b);
        out.push({ op: 'BIN', o: c.o }, { op: 'STORE', name: c.dst });
        break;
      case 'un':
        push(c.a);
        out.push({ op: c.o === '-' ? 'NEG' : 'NOT' }, { op: 'STORE', name: c.dst });
        break;
      case 'print':
        push(c.a);
        out.push({ op: 'PRINT' });
        break;
      case 'goto':
        fix.push({ at: out.push({ op: 'JMP', to: -1 }) - 1, label: c.label });
        break;
      case 'iffalse':
        push(c.a);
        fix.push({ at: out.push({ op: 'JZ', to: -1 }) - 1, label: c.label });
        break;
    }
  }
  out.push({ op: 'HALT' });
  for (const f of fix)
    out[f.at] = {
      ...(out[f.at] as { op: 'JMP' | 'JZ' }),
      to: labels.get(f.label) ?? out.length - 1,
    };
  return out;
}

function stmtTree(s: Stmt, id: () => string): TreeNode {
  const e = (x: Expr) => exprTree(x, () => undefined, 'e');
  const body = (label: string, stmts: readonly Stmt[]): TreeNode => ({
    id: id(),
    label,
    kids: stmts.map((x) => stmtTree(x, id)),
  });
  switch (s.k) {
    case 'let':
      return { id: id(), label: `let ${s.name}`, kids: [e(s.e)] };
    case 'set':
      return { id: id(), label: `${s.name} =`, kids: [e(s.e)] };
    case 'print':
      return { id: id(), label: 'print', kids: [e(s.e)] };
    case 'if':
      return {
        id: id(),
        label: 'if',
        kids: [e(s.c), body('then', s.then), ...(s.else ? [body('else', s.else)] : [])],
      };
    case 'while':
      return { id: id(), label: 'while', kids: [e(s.c), body('do', s.body)] };
    case 'block':
      return body('{ }', s.body);
  }
}

export const TINY_COMPILER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'tiny-compiler',
  legend: [
    { state: 'active', label: 'Current stage' },
    { state: 'found', label: 'Stage done' },
    { state: 'removed', label: 'Error' },
  ],
  help: PROGRAM_HELP + ' Each stage is the topic of its own page in this category.',
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'Factorial loop', values: { program: oneLineProgram(SAMPLE_PROGRAMS[0]) } },
    { label: 'If and else', values: { program: oneLineProgram(SAMPLE_PROGRAMS[1]) } },
    {
      label: 'A type error stops it',
      values: { program: oneLineProgram('let ok = true;\nlet n = 3;\nprint n + ok;') },
    },
  ],
  code: () => [
    'lexer: characters → tokens',
    'parser: tokens → syntax tree',
    'semantic checks: scopes and types',
    'code generation: tree → three-address code',
    'optimiser: constant folding, dead code',
    'back end: three-address code → stack-machine bytecode',
    'run the bytecode',
  ],
  random: (rand) => ({
    program: oneLineProgram([PROGRAM, ...SAMPLE_PROGRAMS][Math.floor(rand() * 5)]),
  }),
  run: (v) => {
    const source = sourceText(v['program']);
    const program = parseProgram(v['program']);
    const lines = prettyLines(v['program']);
    const tokens = significant(source);
    let stage = 0;
    let failed = false;
    let main: ScenePanel[] = [];

    const t = new SceneTracer(() => ({
      chips: [{ label: 'stage', value: `${stage + 1} of ${STAGES.length}` }],
      panels: [
        cellsPanel(
          'stages',
          STAGES,
          Object.fromEntries(
            STAGES.map((_, i) => [
              i,
              i === stage ? (failed ? 'removed' : 'active') : i < stage ? 'found' : 'muted',
            ]),
          ),
          [],
          STAGES.map((_, i) => String(i + 1)),
        ),
        ...main,
      ],
    }));

    main = [sourcePanel(lines, () => undefined)];
    t.snap(
      'Goal: follow one small program through a whole compiler, from characters to a running machine. Each stage reads what the stage before produced and hands on something closer to the machine.',
      -1,
      {},
    );

    stage = 1;
    const byLine = lines.map((_, i) =>
      tokens.filter((tk) => source.slice(0, tk.start).split('\n').length === i + 1),
    );
    main = [
      codePanel(
        'tokens per line',
        byLine.map((ts) => ts.map((tk) => tk.text).join(' · ') || '–'),
        () => undefined,
        lines.map((_, i) => String(i + 1)),
        300,
      ),
    ];
    t.snap(
      `The lexer groups ${plural(source.length, 'character')} into ${plural(tokens.length, 'token')}: names, numbers, keywords, operators. Spaces and line breaks are gone.`,
      0,
      { tokens: tokens.length },
    );

    stage = 2;
    let n = 0;
    const id = () => `n${n++}`;
    const roots = program.map((s) => stmtTree(s, id));
    main = [
      forestPanel('syntax trees, one per statement', roots, undefined, { xGap: 62, yGap: 58 }),
    ];
    t.snap(
      `The parser checks the grammar and builds ${plural(roots.length, 'tree')} – one per statement. Brackets and semicolons have done their job and disappear; precedence is now the shape of the tree.`,
      1,
      { statements: roots.length, nodes: n },
    );

    stage = 3;
    const errors = check(program);
    main = [
      codePanel(
        'semantic checks',
        errors.length ? errors : ['every name is declared', 'every operator gets the right types'],
        () => (errors.length ? 'removed' : 'found'),
        undefined,
        300,
      ),
    ];
    if (errors.length) {
      failed = true;
      t.snap(
        `The checker finds ${plural(errors.length, 'error')}. A compiler stops here: no code is made for a program that makes no sense.`,
        2,
        { errors: errors.length },
      );
      return t.finish(
        `Compilation failed in the semantic checks: ${errors[0]} Fix it and the remaining stages run.`,
        2,
        { errors: errors.length, output: '' },
      );
    }
    t.snap(
      'The checker looks up every name in its scope and gives every expression a type. Nothing is wrong, so code can be made.',
      2,
      { errors: 0 },
    );

    stage = 4;
    const tac = genTac(program);
    main = [codePanel('three-address code', tac.map(instrText), () => undefined, undefined, 180)];
    t.snap(
      `Code generation walks the trees and writes ${plural(tac.length, 'instruction')} with at most one operator each; if and while become jumps to labels.`,
      3,
      { instructions: tac.length },
    );

    stage = 5;
    const better = optimise(tac);
    main = [
      codePanel('before', tac.map(instrText), () => undefined, undefined, 160),
      codePanel('optimised', better.map(instrText), () => 'new', undefined, 160),
    ];
    t.snap(
      better.length < tac.length
        ? `The optimiser folds constants, propagates them and deletes dead code: ${tac.length} → ${better.length} instructions.`
        : 'The optimiser finds nothing to fold or delete in this program.',
      4,
      { before: tac.length, after: better.length },
    );

    stage = 6;
    const bytecode = lower(better);
    main = [codePanel('bytecode', bytecode.map(opText), () => undefined, undefined, 120)];
    t.snap(
      `The back end translates each instruction for a stack machine: push the operands, apply the operator, store the result. ${plural(bytecode.length, 'bytecode instruction')}, jumps now point at instruction numbers.`,
      5,
      { bytecode: bytecode.length },
    );

    stage = 7;
    const r = execute(bytecode);
    main = [
      cellsPanel(
        'output',
        r.output.length ? r.output : ['–'],
        Object.fromEntries(r.output.map((_, i) => [i, 'found'])),
      ),
      {
        kind: 'cells',
        label: 'variables at the end',
        cells: [...r.vars]
          .filter(([k]) => !/^t\d+$/.test(k))
          .map(([name, value]) => ({ id: name, value, caption: name, state: 'default' })),
      },
    ];
    t.snap(
      r.halted
        ? `The machine runs ${plural(r.steps, 'step')} and prints ${r.output.join(', ') || 'nothing'}.`
        : `The machine stopped after ${r.steps} steps – the loop may never end.`,
      6,
      { steps: r.steps },
    );
    return t.finish(
      `From ${plural(source.length, 'character')} to ${plural(bytecode.length, 'bytecode instruction')}: tokens, trees, checks, three-address code, optimisation and bytecode. Output: ${r.output.join(', ') || 'nothing'}.`,
      6,
      { output: r.output.join(' '), steps: r.steps },
    );
  },
};
