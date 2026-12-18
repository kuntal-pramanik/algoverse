/** Thrown by engines when the learner's input cannot be used; the message is shown next to the form. */
export class InputError extends Error {}

export interface IntListRules {
  /** What the numbers are, for the error text, e.g. "numbers" or "weights". */
  readonly what?: string;
  readonly minCount?: number;
  readonly maxCount?: number;
  readonly lo?: number;
  readonly hi?: number;
}

/** Reads `5, 3 8` as whole numbers or throws an {@link InputError} in plain English. */
export function parseInts(text: string | undefined, rules: IntListRules = {}): number[] {
  const { what = 'numbers', minCount = 1, maxCount = 20, lo = -999, hi = 999 } = rules;
  const tokens = (text ?? '').split(/[\s,;]+/).filter(Boolean);
  if (tokens.length < minCount)
    throw new InputError(
      minCount === 1
        ? `Enter some ${what} first, e.g. 5, 3, 8.`
        : `Enter at least ${minCount} ${what}.`,
    );
  if (tokens.length > maxCount)
    throw new InputError(`Please use at most ${maxCount} ${what} so the animation stays readable.`);
  return tokens.map((t) => toInt(t, what, lo, hi));
}

/** Reads one whole number within a range or throws an {@link InputError}. */
export function parseOneInt(
  text: string | undefined,
  what: string,
  lo: number,
  hi: number,
): number {
  const t = (text ?? '').trim();
  if (!t) throw new InputError(`Enter a value for ${what}.`);
  return toInt(t, what, lo, hi);
}

/** Reads non-empty text of limited length or throws an {@link InputError}. */
export function parseText(
  text: string | undefined,
  what: string,
  max: number,
  allowed?: RegExp,
): string {
  const t = (text ?? '').trim();
  if (!t) throw new InputError(`Type the ${what} first.`);
  if (t.length > max) throw new InputError(`Keep the ${what} to at most ${max} characters.`);
  const bad = allowed && [...t].find((c) => !allowed.test(c));
  if (bad) throw new InputError(`"${bad}" cannot be used in the ${what}.`);
  return t;
}

function toInt(token: string, what: string, lo: number, hi: number): number {
  if (!/^[+-]?\d{1,9}$/.test(token))
    throw new InputError(`"${token}" is not a whole number (${what}).`);
  const n = Number(token);
  if (n < lo || n > hi) throw new InputError(`Keep ${what} between ${lo} and ${hi} (found ${n}).`);
  return n;
}
