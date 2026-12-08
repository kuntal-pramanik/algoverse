import { parseNumberList } from '../../../shared/random/seeded-random';

/** Parses one integer form field; returns null when empty or invalid. */
export function intField(text: string): number | null {
  const t = text.trim();
  if (!t || !/^-?\d+$/.test(t)) return null;
  const n = Number(t);
  return Math.abs(n) <= 9999 ? n : null;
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
