/** 32-bit FNV-1a with a final mix, so similar texts land far apart. For teaching, not for security. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h ^= h >>> 16;
  h = Math.imul(h, 0x45d9f3b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Four hex digits – short enough to read in a tree node. */
export const shortHash = (text: string): string =>
  (hash32(text) & 0xffff).toString(16).padStart(4, '0');
