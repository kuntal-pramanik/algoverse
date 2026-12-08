/** Defaults and limits for the math & bits visualizers. */
export const MATH_DEFAULTS = {
  sieve: { n: 100 },
  gcd: { a: 240, b: 46 },
  power: { a: 3, n: 13, m: 1000 },
  bits: { a: 0b1011_0110, b: 0b0110_1100, k: 2, width: 8 as 8 | 16 },
  base: { value: '2024', from: 10, to: 2 },
} as const;

export const MATH_LIMITS = {
  sieveMin: 10,
  sieveMax: 200,
  gcdMax: 1_000_000_000,
  powerAMax: 1_000_000_000,
  powerNMax: 1_000_000_000_000,
  powerMMax: 1_000_000_000,
  baseMax: 2_147_483_647,
} as const;

export const GCD_PRESETS: readonly { a: number; b: number; label: string }[] = [
  { a: 240, b: 46, label: '240, 46' },
  { a: 1071, b: 462, label: '1071, 462' },
  { a: 89, b: 55, label: 'Fibonacci 89, 55 (worst case)' },
  { a: 17, b: 5, label: 'Coprime 17, 5' },
];

export const BASE_PRESETS: readonly { value: string; from: number; to: number; label: string }[] = [
  { value: '2024', from: 10, to: 2, label: '2024₁₀ → binary' },
  { value: '255', from: 10, to: 16, label: '255₁₀ → hex' },
  { value: '1011011', from: 2, to: 10, label: '1011011₂ → decimal' },
  { value: 'BEEF', from: 16, to: 8, label: 'BEEF₁₆ → octal' },
];
