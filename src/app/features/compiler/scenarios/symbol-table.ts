import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { CellsPanel, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { Expr, Stmt, exprText, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, prettyLines, programField, sourcePanel } from './program-view';

interface Scope {
  readonly kind: string;
  readonly line: number;
  readonly names: Map<string, number>;
}

const SHADOW =
  'let x = 1;\nlet y = 2;\n{\n  let x = y + 10;\n  print x;\n  y = x;\n}\nprint x + y;\nprint z;';
const SAMPLES = [
  SHADOW,
  'let a = 1;\nif (a > 0) {\n  let b = a * 2;\n  print b;\n}\nprint b;',
  'let n = 3;\nwhile (n > 0) {\n  let sq = n * n;\n  print sq;\n  n = n - 1;\n}',
  'let x = 1;\nlet x = 2;\nprint x;',
];

/** Names an expression reads, left to right. */
const reads = (e: Expr): string[] =>
  e.k === 'var'
    ? [e.name]
    : e.k === 'bin'
      ? [...reads(e.l), ...reads(e.r)]
      : e.k === 'un'
        ? reads(e.e)
        : [];

export const SYMBOL_TABLE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'symbol-table',
  legend: [
    { state: 'active', label: 'Current line / name' },
    { state: 'found', label: 'The declaration that is meant' },
    { state: 'new', label: 'Just declared' },
    { state: 'removed', label: 'Error' },
  ],
  help:
    PROGRAM_HELP +
    ' Every { … } block opens a new scope; let declares a name in the innermost scope.',
  fields: [programField(SHADOW)],
  examples: [
    { label: 'Used outside its block', values: { program: oneLineProgram(SAMPLES[1]) } },
    { label: 'Declared twice', values: { program: oneLineProgram(SAMPLES[3]) } },
    { label: 'A loop', values: { program: oneLineProgram(SAMPLES[2]) } },
  ],
  code: () => [
    'start with one scope: the global scope',
    'let x = e: resolve the names in e, then declare x in the innermost scope',
    '  x is already declared in that same scope: error',
    'a name is used: search the scopes from the innermost outwards; the first hit is meant',
    '  found nowhere: error "not declared"',
    '{ … }: open a new scope; at "}" close it and forget its names',
    'done: every use is linked to its declaration',
  ],
  random: (rand) => ({ program: oneLineProgram(SAMPLES[Math.floor(rand() * SAMPLES.length)]) }),
  run: (v) => {
    const program = parseProgram(v['program']);
    const lines = prettyLines(v['program']);
    const scopes: Scope[] = [{ kind: 'global', line: 1, names: new Map() }];
    let line = 0;
    let hit: [number, string] | null = null;
    let fresh: [number, string] | null = null;
    let bad: [number, string] | null = null;
    let errorLines = new Set<number>();
    const errors: string[] = [];
    let lookups = 0;

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'scopes open', value: scopes.length },
        { label: 'errors', value: errors.length },
      ],
      panels: [
        sourcePanel(lines, (l) =>
          l === line ? (bad ? 'removed' : 'active') : errorLines.has(l) ? 'removed' : undefined,
        ),
        ...scopes.map((s, depth): CellsPanel => ({
          kind: 'cells',
          label: `scope ${depth}: ${s.kind}${depth ? ` (from line ${s.line})` : ''}`,
          cells: [...s.names].map(([name, at]) => ({
            id: `${depth}:${name}`,
            value: name,
            caption: `line ${at}`,
            state:
              fresh && fresh[0] === depth && fresh[1] === name
                ? 'new'
                : hit && hit[0] === depth && hit[1] === name
                  ? 'found'
                  : bad && bad[0] === depth && bad[1] === name
                    ? 'removed'
                    : 'default',
          })),
          size: 56,
        })),
      ],
    }));
    const vars = () => ({ line, lookups, errors: errors.length });
    const clear = () => {
      hit = null;
      fresh = null;
      bad = null;
    };

    t.snap(
      'Goal: find out which declaration every name refers to. The compiler keeps a symbol table: a stack of scopes, one per block, each mapping names to where they were declared. Looking a name up searches from the innermost scope outwards, so an inner x hides (shadows) an outer x.',
      0,
      vars(),
    );
    const use = (name: string) => {
      clear();
      lookups++;
      for (let d = scopes.length - 1; d >= 0; d--) {
        const at = scopes[d].names.get(name);
        if (at === undefined) continue;
        hit = [d, name];
        const skipped = scopes.length - 1 - d;
        t.snap(
          `"${name}" is used on line ${line}: ${skipped ? `not in the ${plural(skipped, 'inner scope')}, ` : ''}found in scope ${d}, declared on line ${at}.`,
          3,
          vars(),
        );
        return;
      }
      errors.push(name);
      errorLines = new Set([...errorLines, line]);
      bad = [-1, name];
      t.snap(
        `"${name}" is used on line ${line}, but no open scope declares it: error, "${name}" is not declared here.`,
        4,
        vars(),
      );
    };
    const walk = (stmts: readonly Stmt[]): void => {
      for (const s of stmts) {
        line = s.line;
        if (s.k === 'let' || s.k === 'set') {
          reads(s.e).forEach(use);
          if (s.k === 'set') {
            use(s.name);
            continue;
          }
          clear();
          const top = scopes.length - 1;
          const before = scopes[top].names.get(s.name);
          if (before !== undefined) {
            errors.push(s.name);
            errorLines = new Set([...errorLines, line]);
            bad = [top, s.name];
            t.snap(
              `let ${s.name} on line ${line}: "${s.name}" is already declared in this scope (line ${before}). Error – one scope cannot hold the same name twice.`,
              2,
              vars(),
            );
            continue;
          }
          scopes[top].names.set(s.name, line);
          fresh = [top, s.name];
          const outer = scopes
            .slice(0, top)
            .map((sc) => sc.names.has(s.name))
            .lastIndexOf(true);
          t.snap(
            `let ${s.name} = ${exprText(s.e)}: declare "${s.name}" in scope ${top}.${outer >= 0 ? ` It shadows the "${s.name}" of scope ${outer} until this block ends.` : ''}`,
            1,
            vars(),
          );
          continue;
        }
        if (s.k === 'print') {
          reads(s.e).forEach(use);
          continue;
        }
        if (s.k === 'if' || s.k === 'while') reads(s.c).forEach(use);
        const blocks =
          s.k === 'if'
            ? [s.then, ...(s.else ? [s.else] : [])]
            : s.k === 'while'
              ? [s.body]
              : [s.body];
        for (const body of blocks) {
          clear();
          line = s.line;
          scopes.push({
            kind: s.k === 'block' ? 'block' : `${s.k} block`,
            line: s.line,
            names: new Map(),
          });
          t.snap(
            `Line ${line}: a block starts, so open scope ${scopes.length - 1}. Names declared inside live only until its "}".`,
            5,
            vars(),
          );
          walk(body);
          clear();
          line = s.end;
          const gone = [...scopes.at(-1)!.names.keys()];
          t.snap(
            `"}" on line ${line} closes scope ${scopes.length - 1}${gone.length ? `: ${gone.join(', ')} ${gone.length === 1 ? 'is' : 'are'} forgotten` : ''}.`,
            5,
            vars(),
          );
          scopes.pop();
        }
      }
    };
    walk(program);
    clear();
    line = 0;
    return t.finish(
      errors.length
        ? `Done: ${plural(lookups, 'lookup')}, ${plural(errors.length, 'error')} (${[...new Set(errors)].join(', ')}). A compiler reports them all with their lines instead of stopping at the first.`
        : `Done: ${plural(lookups, 'lookup')}, and every name was found. Later stages use these links to give each variable its own storage.`,
      6,
      { lookups, errors: errors.length },
    );
  },
};
