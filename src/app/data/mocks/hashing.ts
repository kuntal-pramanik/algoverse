/** Deterministic starting table + a first key that collides, so the demo plays immediately. */
export const HASHING_DEFAULTS = {
  m: 11,
  keys: [15, 11, 27, 8, 12, 4],
  demoKey: 26,
} as const;

/** Prime table sizes offered as quick picks (primes spread `k mod m` evenly). */
export const HASH_PRIME_SIZES = [5, 7, 11, 13, 17, 19, 23] as const;
