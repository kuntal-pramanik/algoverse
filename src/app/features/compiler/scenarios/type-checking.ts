import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';
import { forestPanel, TreeNode } from './forest';
import { Expr, Stmt, exprNodes, exprText, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, prettyLines, programField, sourcePanel } from './program-view';

export type Type = 'int' | 'bool' | 'error';

const PROGRAM =
  'let n = 4;\nlet big = n > 3;\nif (big) {\n  n = n + 1;\n}\nlet bad = n + big;\nwhile (n) {\n  n = n - 1;\n}';
const SAMPLES = [
  PROGRAM,
  'let a = 3;\nlet ok = a < 5 && !(a == 0);\nprint ok;',
  'let x = true;\nx = 1;\nprint -x;',
  'let s = 0;\nlet i = 1;\nwhile (i <= 3) {\n  s = s + i;\n  i = i + 1;\n}\nprint s;',
];

const ARITH = ['+', '-', '*', '/', '%'];
const COMPARE = ['<', '>', '<=', '>='];
const EQUAL = ['==', '!='];

/** Type of an operator node from its operand types, with the reason for the note. */
export function typeOf(
  e: Expr,
  kids: readonly Type[],
  lookup: (name: string) => Type | undefined,
): { type: Type; why: string; line: number; error: boolean } {
  const ok = (type: Type, why: string, line: number) => ({ type, why, line, error: false });
  const bad = (why: string, line: number) => ({ type: 'error' as Type, why, line, error: true });
  switch (e.k) {
    case 'num':
      return ok('int', `${e.v} is a number: int`, 0);
    case 'bool':
      return ok('bool', `${e.v} is a truth value: bool`, 0);
    case 'var': {
      const t = lookup(e.name);
      return t
        ? ok(t, `"${e.name}" was declared as ${t}`, 0)
        : bad(`"${e.name}" is not declared`, 0);
    }
    case 'un': {
      const [a] = kids;
      if (a === 'error') return ok('error', `the operand already has an error`, 3);
      const want: Type = e.op === '-' ? 'int' : 'bool';
      return a === want
        ? ok(want, `${e.op} turns ${want} into ${want}`, 3)
        : bad(`${e.op} needs ${want}, but its operand is ${a}`, 3);
    }
    case 'bin': {
      const [a, b] = kids;
      if (a === 'error' || b === 'error')
        return ok('error', 'an operand already has an error, so no new message', 6);
      if (ARITH.includes(e.op) || COMPARE.includes(e.op)) {
        const result: Type = ARITH.includes(e.op) ? 'int' : 'bool';
        const line = ARITH.includes(e.op) ? 1 : 2;
        return a === 'int' && b === 'int'
          ? ok(result, `int ${e.op} int gives ${result}`, line)
          : bad(`${e.op} needs two ints, but got ${a} and ${b}`, line);
      }
      if (EQUAL.includes(e.op))
        return a === b
          ? ok('bool', `${a} ${e.op} ${b} compares equal types: bool`, 2)
          : bad(`${e.op} compares ${a} with ${b}`, 2);
      return a === 'bool' && b === 'bool'
        ? ok('bool', `bool ${e.op} bool gives bool`, 3)
        : bad(`${e.op} needs two bools, but got ${a} and ${b}`, 3);
    }
  }
}

const opLabel = (e: Expr): string =>
  e.k === 'num' ? String(e.v) : e.k === 'bool' ? String(e.v) : e.k === 'var' ? e.name : e.op;

/** Drawing of an expression; `type` gives the label under each node. */
export function exprTree(e: Expr, sub: (e: Expr) => string | undefined, tag = ''): TreeNode {
  const kids = e.k === 'bin' ? [e.l, e.r] : e.k === 'un' ? [e.e] : [];
  return {
    id: `${tag}${e.id}`,
    label: opLabel(e),
    sub: sub(e),
    kids: kids.map((k) => exprTree(k, sub, tag)),
  };
}

export const TYPE_CHECKING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'type-checking',
  legend: [
    { state: 'active', label: 'Being typed' },
    { state: 'found', label: 'Type known' },
    { state: 'removed', label: 'Type error' },
  ],
  help:
    PROGRAM_HELP +
    ' There are two types, int and bool; a variable gets the type of the value it is declared with.',
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'All fine', values: { program: oneLineProgram(SAMPLES[3]) } },
    { label: 'Logic', values: { program: oneLineProgram(SAMPLES[1]) } },
    { label: 'Wrong assignment', values: { program: oneLineProgram(SAMPLES[2]) } },
  ],
  code: () => [
    'number → int;  true / false → bool;  a name → the type it was declared with',
    '+ − * / %:  int and int → int',
    '< > <= >=:  int and int → bool;   == !=:  two equal types → bool',
    '&& ||:  bool and bool → bool;   !:  bool → bool;   unary −:  int → int',
    'let x = e: x gets the type of e;   x = e: e must have the type of x',
    'if / while: the condition must be bool',
    'a mismatch is an error; the node gets the type "error", which hides follow-up errors',
  ],
  random: (rand) => ({ program: oneLineProgram(SAMPLES[Math.floor(rand() * SAMPLES.length)]) }),
  run: (v) => {
    const program = parseProgram(v['program']);
    const lines = prettyLines(v['program']);
    const scopes: Map<string, Type>[] = [new Map()];
    const types = new Map<number, Type>();
    let tree: TreeNode | null = null;
    let focus: number | null = null;
    let line = 0;
    let errors = 0;
    const errorLines = new Set<number>();
    let statement = '';

    const lookup = (name: string) => {
      for (let d = scopes.length - 1; d >= 0; d--)
        if (scopes[d].has(name)) return scopes[d].get(name);
      return undefined;
    };
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'statement', value: statement || '–' },
        { label: 'errors', value: errors },
      ],
      panels: [
        sourcePanel(lines, (l) =>
          l === line ? 'active' : errorLines.has(l) ? 'removed' : undefined,
        ),
        forestPanel('expression with its types', tree ? [tree] : [], (n) =>
          n.id === String(focus)
            ? 'active'
            : n.sub === 'error'
              ? 'removed'
              : n.sub
                ? 'found'
                : undefined,
        ),
        {
          kind: 'cells',
          label: 'variables and their types',
          cells: scopes.flatMap((s, d) =>
            [...s].map(([name, ty]) => ({
              id: `${d}:${name}`,
              value: name,
              caption: ty,
              state: ty === 'error' ? 'removed' : 'default',
            })),
          ),
          size: 56,
        },
      ],
    }));
    const vars = () => ({ line, errors });
    const draw = (e: Expr) => (tree = exprTree(e, (x) => types.get(x.id)));

    t.snap(
      'Goal: find type errors before the program runs. Every expression gets a type – int or bool – computed from the types of its parts, so types travel up the tree from the leaves. Where an operator gets the wrong types, that is an error.',
      -1,
      vars(),
    );
    const check = (e: Expr): Type => {
      draw(e);
      for (const n of exprNodes(e)) {
        const kids =
          n.k === 'bin'
            ? [types.get(n.l.id)!, types.get(n.r.id)!]
            : n.k === 'un'
              ? [types.get(n.e.id)!]
              : [];
        const r = typeOf(n, kids, lookup);
        types.set(n.id, r.type);
        focus = n.id;
        if (r.error) {
          errors++;
          errorLines.add(line);
        }
        draw(e);
        if (n.k === 'num' || n.k === 'bool') continue; // literals are obvious
        t.snap(
          `${r.error ? 'Error: ' : ''}${r.why}${n.k === 'var' ? '' : ` → ${r.type}`}.`,
          r.line,
          vars(),
        );
      }
      focus = null;
      return types.get(e.id)!;
    };
    const walk = (stmts: readonly Stmt[]) => {
      for (const s of stmts) {
        line = s.line;
        if (s.k === 'let' || s.k === 'set' || s.k === 'print') {
          statement =
            s.k === 'print'
              ? `print ${exprText(s.e)}`
              : `${s.k === 'let' ? 'let ' : ''}${s.name} = ${exprText(s.e)}`;
          const ty = check(s.e);
          if (s.k === 'let') {
            scopes.at(-1)!.set(s.name, ty);
            t.snap(
              `let ${s.name}: the value is ${ty}, so "${s.name}" has type ${ty} from now on.`,
              4,
              vars(),
            );
          } else if (s.k === 'set') {
            const want = lookup(s.name);
            if (!want) {
              errors++;
              errorLines.add(line);
              t.snap(`Error: "${s.name}" is not declared, so it cannot be assigned.`, 6, vars());
            } else if (want !== ty && ty !== 'error' && want !== 'error') {
              errors++;
              errorLines.add(line);
              t.snap(
                `Error: "${s.name}" is ${want}, but the value is ${ty}. A variable keeps its type.`,
                4,
                vars(),
              );
            } else t.snap(`"${s.name}" is ${want} and gets a ${ty}: fine.`, 4, vars());
          }
          continue;
        }
        if (s.k === 'if' || s.k === 'while') {
          statement = `${s.k} (${exprText(s.c)})`;
          const ty = check(s.c);
          if (ty !== 'bool' && ty !== 'error') {
            errors++;
            errorLines.add(line);
            t.snap(
              `Error: the condition of ${s.k} must be bool, but it is ${ty}. (Some languages treat 0 as false; this one does not.)`,
              5,
              vars(),
            );
          } else t.snap(`The condition is ${ty}${ty === 'bool' ? ': fine' : ''}.`, 5, vars());
        }
        const blocks =
          s.k === 'if'
            ? [s.then, ...(s.else ? [s.else] : [])]
            : s.k === 'while' || s.k === 'block'
              ? [s.body]
              : [];
        for (const b of blocks) {
          scopes.push(new Map());
          walk(b);
          scopes.pop();
        }
      }
    };
    walk(program);
    line = 0;
    tree = null;
    statement = '';
    return t.finish(
      errors
        ? `Done: ${plural(errors, 'type error')}. The program is rejected before it runs – these bugs never reach the user.`
        : 'Done: no type errors. Every operator gets the types it needs, so code generation can rely on them.',
      6,
      { errors },
    );
  },
};
