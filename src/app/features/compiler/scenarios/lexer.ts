import { InputError } from '../../../shared/input/parse';

/** What a token is; `space` and `comment` are skipped by the parser. */
export type TokenKind =
  'space' | 'comment' | 'keyword' | 'name' | 'number' | 'operator' | 'bracket' | 'error' | 'end';

export interface Token {
  readonly kind: TokenKind;
  readonly text: string;
  /** Index of the first character in the source. */
  readonly start: number;
}

export interface LexRule {
  readonly kind: TokenKind;
  /** Short name for a cell. */
  readonly short: string;
  /** Shown in the rule table. */
  readonly pattern: string;
  readonly re: RegExp;
}

export const KEYWORDS = ['if', 'else', 'while', 'let', 'print', 'true', 'false'] as const;

/** The rules of the small language, in priority order (an earlier rule wins a tie). */
export const LEX_RULES: readonly LexRule[] = [
  { kind: 'space', short: 'space', pattern: 'spaces', re: /^[ \t\n]+/ },
  { kind: 'comment', short: '//', pattern: '// … end of line', re: /^\/\/[^\n]*/ },
  {
    kind: 'keyword',
    short: 'keywd',
    pattern: KEYWORDS.join(' | '),
    re: new RegExp(`^(${KEYWORDS.join('|')})`),
  },
  {
    kind: 'name',
    short: 'name',
    pattern: 'letter (letter | digit)*',
    re: /^[A-Za-z_][A-Za-z0-9_]*/,
  },
  { kind: 'number', short: 'num', pattern: 'digit+', re: /^[0-9]+/ },
  { kind: 'operator', short: 'op', pattern: '+ - * / % < > = !', re: /^[-+*/%<>=!]/ },
  { kind: 'operator', short: 'op2', pattern: '== != <= >= && ||', re: /^(==|!=|<=|>=|&&|\|\|)/ },
  { kind: 'bracket', short: '( ) ;', pattern: '( ) { } ;', re: /^[(){};]/ },
];

export interface Candidate {
  readonly rule: number;
  readonly text: string;
}

/** Every rule that matches at `pos`, with what it matches. */
export function candidates(source: string, pos: number): Candidate[] {
  const rest = source.slice(pos);
  const out: Candidate[] = [];
  LEX_RULES.forEach((r, rule) => {
    const m = r.re.exec(rest);
    if (m) out.push({ rule, text: m[0] });
  });
  return out;
}

/** Longest match, ties going to the earlier rule; or simply the first rule that matches. */
export function choose(found: readonly Candidate[], longest = true): Candidate | undefined {
  if (!longest) return found[0];
  return found.reduce<Candidate | undefined>(
    (best, c) => (!best || c.text.length > best.text.length ? c : best),
    undefined,
  );
}

/** All tokens of a source text, spaces and comments included. */
export function tokenize(source: string, longest = true): Token[] {
  const out: Token[] = [];
  let pos = 0;
  while (pos < source.length) {
    const c = choose(candidates(source, pos), longest);
    const text = c ? c.text : source[pos];
    out.push({ kind: c ? LEX_RULES[c.rule].kind : 'error', text, start: pos });
    pos += text.length;
  }
  return out;
}

/** Tokens the parser reads: no spaces or comments; unknown characters are an input error. */
export function significant(source: string): Token[] {
  const all = tokenize(source);
  const bad = all.find((t) => t.kind === 'error');
  if (bad) throw new InputError(`"${bad.text}" is not part of the language.`);
  return all.filter((t) => t.kind !== 'space' && t.kind !== 'comment');
}

/** Shows invisible characters in a cell. */
export const visible = (c: string): string => (c === ' ' ? '␣' : c === '\n' ? '↵' : c);
