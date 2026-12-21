import { InputError } from '../../../shared/input/parse';

/** Reads one decimal number such as `0.1`, `-3` or `2.5` within a range. */
export function parseDecimal(
  text: string | undefined,
  what: string,
  lo: number,
  hi: number,
): number {
  const t = (text ?? '').trim();
  if (!t) throw new InputError(`Enter a value for ${what}.`);
  if (!/^[+-]?(\d{1,4}(\.\d{1,4})?|\.\d{1,4})$/.test(t))
    throw new InputError(`"${t}" is not a number (${what}); write it like 0.1 or -2.5.`);
  const n = Number(t);
  if (n < lo || n > hi) throw new InputError(`Keep ${what} between ${lo} and ${hi} (found ${n}).`);
  return n;
}

/** A number with at most `d` decimals, without trailing zeros and without "-0". */
export function fmt(n: number, d = 3): string {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '−∞';
  const r = Number(n.toFixed(d));
  return String(Object.is(r, -0) ? 0 : r);
}

/** Squared distance between two points. */
export const dist2 = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
