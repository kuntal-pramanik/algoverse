import { parseNumberList } from '../../../shared/random/seeded-random';

/** Parses one integer form field; returns null when empty or invalid. */
export function intField(text: string): number | null {
  const t = text.trim();
  if (!t || !/^-?\d+$/.test(t)) return null;
  const n = Number(t);
  return Math.abs(n) <= 9999 ? n : null;
}

/** Parses an index from 0 to `max`, or null. Used for shared links, which are user input too. */
export function indexField(text: string | undefined, max: number): number | null {
  const i = intField(text ?? '');
  return i !== null && i >= 0 && i <= max ? i : null;
}

/** Calls `use` with the number in `text`; false when it is not a valid one. */
export function withInt(text: string | undefined, use: (v: number) => void): boolean {
  const v = intField(text ?? '');
  if (v === null) return false;
  use(v);
  return true;
}

/** Parses a comma list for "load my own values" forms. */
export function listField(text: string, max: number): { values: number[]; error: string } {
  const values = parseNumberList(text, 999);
  if (!text.trim()) return { values: [], error: '' };
  if (values.length > max) return { values: [], error: `Please enter at most ${max} numbers.` };
  if (values.some((v) => Math.abs(v) > 9999))
    return { values: [], error: 'Keep values between −9999 and 9999.' };
  return { values, error: '' };
}
