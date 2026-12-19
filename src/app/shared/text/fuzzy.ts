/**
 * Number of typing slips between two words: a missing, extra or wrong letter, or two letters in
 * the wrong order. Stops early and returns `max + 1` once the words are too different.
 */
export function typoDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let twoBack: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d = Math.min(d, twoBack[j - 2] + 1);
      row.push(d);
    }
    if (Math.min(...row) > max) return max + 1;
    twoBack = prev;
    prev = row;
  }
  return prev[b.length];
}

/** Slips allowed for a word of this length: short words must be typed correctly. */
export const allowedTypos = (length: number): number => (length < 4 ? 0 : length < 7 ? 1 : 2);

/**
 * Slips between what was typed and a word, or `Infinity` when they do not match. The typed text
 * may be only the beginning of the word ("dijsk" → "dijkstra").
 */
export function fuzzyWord(typed: string, word: string): number {
  const max = allowedTypos(typed.length);
  if (!max) return word.startsWith(typed) ? 0 : Infinity;
  let best = typoDistance(typed, word, max);
  for (let n = typed.length - 1; n <= Math.min(word.length - 1, typed.length + 1); n++)
    best = Math.min(best, typoDistance(typed, word.slice(0, n), max));
  return best <= max ? best : Infinity;
}

/** Lower-case words of a text ("B+ tree" → "b+", "tree"). */
export const words = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[\s\-–/(),.:'’]+/)
    .filter(Boolean);
