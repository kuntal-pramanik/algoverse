/** Deterministic PRNG (mulberry32) so prerendered pages hydrate with identical data. */
export function seededRandom(seed = 42): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] (inclusive). */
export function randomInt(rand: () => number, min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min;
}

export function randomArray(length: number, min: number, max: number, seed = 42): number[] {
  const rand = seededRandom(seed);
  return Array.from({ length }, () => randomInt(rand, min, max));
}

export function shuffle<T>(items: readonly T[], seed = 7): T[] {
  const rand = seededRandom(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A fresh, non-deterministic seed – call only from user interactions (browser). */
export function freshSeed(): number {
  return Math.floor(Math.random() * 1_000_000_000);
}

/** Parses "5, 3 ,9" style user input into numbers (ignores junk). */
export function parseNumberList(text: string, limit = 40): number[] {
  return text
    .split(/[\s,;]+/)
    .map((t) => Number(t))
    .filter((n) => Number.isFinite(n))
    .map((n) => Math.round(n))
    .slice(0, limit);
}
