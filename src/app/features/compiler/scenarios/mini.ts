import { InputError } from '../../../shared/input/parse';
import { Token, significant } from './lexer';

/**
 * The small language of the compiler topics:
 *   let x = e;   x = e;   print e;   if (e) { … } else { … }   while (e) { … }   { … }
 * Expressions: numbers, true/false, names, + - * / %, < > <= >= == !=, && || !, unary -, brackets.
 */
export type Expr =
  | { readonly k: 'num'; readonly v: number; readonly id: number }
  | { readonly k: 'bool'; readonly v: boolean; readonly id: number }
  | { readonly k: 'var'; readonly name: string; readonly id: number }
  | {
      readonly k: 'bin';
      readonly op: string;
      readonly l: Expr;
      readonly r: Expr;
      readonly id: number;
    }
  | { readonly k: 'un'; readonly op: string; readonly e: Expr; readonly id: number };

export type Stmt =
  | { readonly k: 'let'; readonly name: string; readonly e: Expr; readonly line: number }
  | { readonly k: 'set'; readonly name: string; readonly e: Expr; readonly line: number }
  | { readonly k: 'print'; readonly e: Expr; readonly line: number }
  | {
      readonly k: 'if';
      readonly c: Expr;
      readonly then: readonly Stmt[];
      readonly else: readonly Stmt[] | null;
      readonly line: number;
      /** Line of the closing brace of the whole statement. */
      readonly end: number;
    }
  | {
      readonly k: 'while';
      readonly c: Expr;
      readonly body: readonly Stmt[];
      readonly line: number;
      readonly end: number;
    }
  | {
      readonly k: 'block';
      readonly body: readonly Stmt[];
      readonly line: number;
      readonly end: number;
    };

export const PREC: Readonly<Record<string, number>> = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '<': 4,
  '>': 4,
  '<=': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  '%': 6,
};

const MAX_SOURCE = 400;
const MAX_LINES = 18;

/** Line number (from 1) of every character. */
function lineOf(source: string): (pos: number) => number {
  const starts = [0];
  [...source].forEach((c, i) => c === '\n' && starts.push(i + 1));
  return (pos) => {
    let l = 0;
    while (l + 1 < starts.length && starts[l + 1] <= pos) l++;
    return l + 1;
  };
}

/** Program text from a form field: "\n" may be typed as a real line break or as "⏎". */
export const sourceText = (text: string | undefined): string =>
  (text ?? '').replace(/\r/g, '').replace(/ ?⏎ ?/g, '\n');

/** The program as lines, for the source panel. */
export const sourceLines = (source: string): string[] => source.split('\n');

/** Parses a program; throws {@link InputError} with the line of the problem. */
export function parseProgram(text: string | undefined): Stmt[] {
  const source = sourceText(text);
  if (!source.trim())
    throw new InputError('Type a small program first, e.g. let x = 2; print x * 3;');
  if (source.length > MAX_SOURCE)
    throw new InputError(`Keep the program to at most ${MAX_SOURCE} characters.`);
  if (source.split('\n').length > MAX_LINES)
    throw new InputError(`Keep the program to at most ${MAX_LINES} lines.`);
  const tokens = significant(source);
  const line = lineOf(source);
  let i = 0;
  let ids = 0;
  const peek = (): Token | undefined => tokens[i];
  const at = () => (peek() ? line(peek()!.start) : line(source.length));
  const fail = (what: string): never => {
    const t = peek();
    throw new InputError(`Line ${at()}: ${what}, but found ${t ? `"${t.text}"` : 'the end'}.`);
  };
  const is = (text: string) => peek()?.text === text;
  const expect = (text: string, after: string) => {
    if (!is(text)) fail(`"${text}" expected ${after}`);
    i++;
  };

  const primary = (): Expr => {
    const t = peek();
    if (!t) return fail('a value expected');
    if (t.kind === 'number') {
      i++;
      const v = Number(t.text);
      if (v > 99999) throw new InputError(`Line ${line(t.start)}: keep numbers below 100000.`);
      return { k: 'num', v, id: ids++ };
    }
    if (t.text === 'true' || t.text === 'false') {
      i++;
      return { k: 'bool', v: t.text === 'true', id: ids++ };
    }
    if (t.kind === 'name') {
      i++;
      return { k: 'var', name: t.text, id: ids++ };
    }
    if (t.text === '(') {
      i++;
      const e = expr(1);
      expect(')', 'to close the bracket');
      return e;
    }
    if (t.text === '-' || t.text === '!') {
      i++;
      const e = primary();
      return { k: 'un', op: t.text, e, id: ids++ };
    }
    return fail('a value expected');
  };
  const expr = (min: number): Expr => {
    let l = primary();
    for (;;) {
      const op = peek()?.text ?? '';
      const p = PREC[op];
      if (p === undefined || p < min) return l;
      i++;
      const r = expr(p + 1);
      l = { k: 'bin', op, l, r, id: ids++ };
    }
  };
  const block = (): { body: Stmt[]; end: number } => {
    expect('{', 'to start a block');
    const body: Stmt[] = [];
    while (peek() && !is('}')) body.push(stmt());
    const end = at();
    expect('}', 'to close the block');
    return { body, end };
  };
  const stmt = (): Stmt => {
    const t = peek()!;
    const ln = line(t.start);
    if (t.text === 'let' || (t.kind === 'name' && tokens[i + 1]?.text === '=')) {
      const isLet = t.text === 'let';
      if (isLet) i++;
      const n = peek();
      if (n?.kind !== 'name') fail('a name expected');
      i++;
      expect('=', `after "${n!.text}"`);
      const e = expr(1);
      expect(';', 'at the end of the statement');
      return isLet
        ? { k: 'let', name: n!.text, e, line: ln }
        : { k: 'set', name: n!.text, e, line: ln };
    }
    if (t.text === 'print') {
      i++;
      const e = expr(1);
      expect(';', 'at the end of the statement');
      return { k: 'print', e, line: ln };
    }
    if (t.text === 'if' || t.text === 'while') {
      i++;
      expect('(', `after "${t.text}"`);
      const c = expr(1);
      expect(')', 'after the condition');
      const b = block();
      if (t.text === 'while') return { k: 'while', c, body: b.body, line: ln, end: b.end };
      if (is('else')) {
        i++;
        const e = block();
        return { k: 'if', c, then: b.body, else: e.body, line: ln, end: e.end };
      }
      return { k: 'if', c, then: b.body, else: null, line: ln, end: b.end };
    }
    if (t.text === '{') {
      const b = block();
      return { k: 'block', body: b.body, line: ln, end: b.end };
    }
    return fail('a statement expected (let, print, if, while, a block or an assignment)');
  };
  const program: Stmt[] = [];
  while (peek()) program.push(stmt());
  return program;
}

/** Source-like text of an expression, with brackets only where needed. */
export function exprText(e: Expr, outer = 0): string {
  switch (e.k) {
    case 'num':
      return String(e.v);
    case 'bool':
      return String(e.v);
    case 'var':
      return e.name;
    case 'un':
      return `${e.op}${exprText(e.e, 9)}`;
    case 'bin': {
      const p = PREC[e.op];
      const s = `${exprText(e.l, p)} ${e.op} ${exprText(e.r, p + 1)}`;
      return p < outer ? `(${s})` : s;
    }
  }
}

/** Every expression node, children first. */
export function exprNodes(e: Expr): Expr[] {
  if (e.k === 'bin') return [...exprNodes(e.l), ...exprNodes(e.r), e];
  if (e.k === 'un') return [...exprNodes(e.e), e];
  return [e];
}

/** Integer arithmetic of the language; null where it fails (division by zero). */
export function evalBinary(op: string, a: number, b: number): number | null {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return b === 0 ? null : Math.trunc(a / b);
    case '%':
      return b === 0 ? null : a % b;
    case '<':
      return +(a < b);
    case '>':
      return +(a > b);
    case '<=':
      return +(a <= b);
    case '>=':
      return +(a >= b);
    case '==':
      return +(a === b);
    case '!=':
      return +(a !== b);
    case '&&':
      return +(!!a && !!b);
    case '||':
      return +(!!a || !!b);
  }
  return null;
}

export const SAMPLE_PROGRAMS: readonly string[] = [
  'let n = 5;\nlet f = 1;\nwhile (n > 1) {\n  f = f * n;\n  n = n - 1;\n}\nprint f;',
  'let a = 2 * 3;\nlet b = a + 4;\nif (b > 9) {\n  print b;\n} else {\n  print a;\n}',
  'let x = 10;\nlet y = 0;\nwhile (x > 0) {\n  y = y + x;\n  x = x - 3;\n}\nprint y;',
  'let s = 0;\nlet i = 1;\nwhile (i <= 4) {\n  s = s + i * i;\n  i = i + 1;\n}\nprint s;',
];

/** A program as one line for a text field, line breaks shown as ⏎. */
export const oneLineProgram = (p: string): string => p.replace(/\n\s*/g, ' ⏎ ');
