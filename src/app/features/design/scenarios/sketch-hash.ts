/**
 * 32-bit FNV-1a followed by the MurmurHash3 finaliser, so similar texts land far apart. Different
 * `seed`s give independent-looking hash functions (one per Count-Min row). For teaching, not security.
 */
export function sketchHash(text: string, seed = 0): number {
  let h = (0x811c9dc5 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The 32 bits of `h`, most significant first. */
export const bitsOf = (h: number): number[] =>
  Array.from({ length: 32 }, (_, i) => (h >>> (31 - i)) & 1);
