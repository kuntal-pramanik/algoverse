import { InputError } from '../../../shared/input/parse';

/** Reads "3 5, 7" as distinct whole numbers in 1..max; an empty box, "none" or "-" means none. */
export function parseNumberSet(text: string | undefined, what: string, max: number): number[] {
  const t = (text ?? '').trim();
  if (!t || /^(none|-|–)$/i.test(t)) return [];
  const tokens = t.split(/[\s,;]+/).filter(Boolean);
  if (tokens.length > 12) throw new InputError(`Please list at most 12 ${what}.`);
  const out = new Set<number>();
  for (const tok of tokens) {
    if (!/^\d{1,3}$/.test(tok))
      throw new InputError(
        `"${tok}" is not a number in the list of ${what}: write numbers such as 3 5, or "none".`,
      );
    const n = Number(tok);
    if (n < 1 || n > max)
      throw new InputError(`Keep the ${what} between 1 and ${max} (found ${n}).`);
    out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}
