import { InputError } from '../../../shared/input/parse';

/** Binary operators of the expression topics, from weakest to strongest. */
export const BINARY: Readonly<Record<string, { readonly prec: number; readonly right: boolean }>> =
  {
    '+': { prec: 1, right: false },
    '-': { prec: 1, right: false },
    '*': { prec: 2, right: false },
    '/': { prec: 2, right: false },
    '%': { prec: 2, right: false },
    '^': { prec: 3, right: true },
  };

export interface ExprToken {
  readonly kind: 'num' | 'name' | 'op' | '(' | ')';
  readonly text: string;
}

const MAX_TOKENS = 25;

/** Reads `3 + 4 * (2 - x)` into tokens; `-` directly before a value is unary when allowed. */
export function exprTokens(text: string | undefined, unary = false): ExprToken[] {
  const src = (text ?? '').trim();
  if (!src) throw new InputError('Type an expression first, e.g. 3 + 4 * 2.');
  const out: ExprToken[] = [];
  const re = /\s*(\d+|[A-Za-z_]\w*|[-+*/%^()])/y;
  let i = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) {
      i++;
      continue;
    }
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m)
      throw new InputError(
        `"${src[i]}" cannot be used here: use numbers, names, + - * / % ^ and brackets.`,
      );
    const t = m[1];
    i = re.lastIndex;
    if (/^\d/.test(t)) {
      if (t.length > 4) throw new InputError(`Keep numbers below 10000 (found ${t}).`);
      out.push({ kind: 'num', text: t });
    } else if (/^\w/.test(t)) out.push({ kind: 'name', text: t });
    else if (t === '(' || t === ')') out.push({ kind: t, text: t });
    else {
      const prev = out.at(-1);
      const isUnary = t === '-' && (!prev || prev.kind === 'op' || prev.kind === '(');
      if (isUnary && !unary)
        throw new InputError(
          'A minus sign in front of a value is not handled here: write (0 - x) instead.',
        );
      out.push({ kind: 'op', text: isUnary ? 'neg' : t });
    }
  }
  if (out.length > MAX_TOKENS)
    throw new InputError(`Please use at most ${MAX_TOKENS} tokens so every step stays readable.`);
  return out;
}

export function applyOp(op: string, a: number, b: number): number | null {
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
    case '^':
      return b < 0 || b > 30 ? null : a ** b;
  }
  return null;
}

/** Postfix by the shunting-yard rules (no steps); throws on unbalanced brackets. */
export function toPostfix(tokens: readonly ExprToken[]): string[] {
  const out: string[] = [];
  const stack: string[] = [];
  for (const t of tokens) {
    if (t.kind === 'num' || t.kind === 'name') out.push(t.text);
    else if (t.kind === '(') stack.push('(');
    else if (t.kind === ')') {
      while (stack.length && stack.at(-1) !== '(') out.push(stack.pop()!);
      if (!stack.length) throw new InputError('There is a ")" without a matching "(".');
      stack.pop();
    } else {
      const o = BINARY[t.text];
      while (stack.length && stack.at(-1) !== '(') {
        const top = BINARY[stack.at(-1)!];
        if (top.prec > o.prec || (top.prec === o.prec && !o.right)) out.push(stack.pop()!);
        else break;
      }
      stack.push(t.text);
    }
  }
  while (stack.length) {
    const s = stack.pop()!;
    if (s === '(') throw new InputError('A "(" is never closed.');
    out.push(s);
  }
  return out;
}

/** Checks that operands and operators alternate, so no expression is half finished. */
export function checkShape(tokens: readonly ExprToken[]): void {
  let wantValue = true;
  for (const t of tokens) {
    if (t.kind === '(' || (t.kind === 'op' && t.text === 'neg')) {
      if (!wantValue)
        throw new InputError(
          `"${t.text === 'neg' ? '-' : '('}" follows a value: an operator is missing.`,
        );
    } else if (t.kind === ')') {
      if (wantValue) throw new InputError('A ")" comes where a value is expected.');
    } else if (t.kind === 'op') {
      if (wantValue) throw new InputError(`"${t.text}" needs a value in front of it.`);
      wantValue = true;
    } else {
      if (!wantValue) throw new InputError(`"${t.text}" follows a value: an operator is missing.`);
      wantValue = false;
    }
  }
  if (wantValue) throw new InputError('The expression ends with an operator: a value is missing.');
}
