/** A ready-made text / pattern pair for the string-matching page. */
export interface StringPreset {
  readonly label: string;
  readonly text: string;
  readonly pattern: string;
  readonly modulus?: number;
}

export const STRING_DEFAULT = {
  text: 'ABABDABACDABABCABAB',
  pattern: 'ABABCABAB',
  modulus: 101,
} as const;

export const STRING_PRESETS: readonly StringPreset[] = [
  { label: 'Classic KMP', text: 'ABABDABACDABABCABAB', pattern: 'ABABCABAB' },
  { label: 'Repeated matches', text: 'AABAACAADAABAABA', pattern: 'AABA' },
  { label: 'DNA', text: 'GATTACAGATTACCAGATTACA', pattern: 'GATTACA' },
  { label: 'Spurious hash hit (q = 13)', text: 'CDABBCABCD', pattern: 'BCD', modulus: 13 },
  { label: 'Worst case for naive', text: 'AAAAAAAAAAAAAAAAAAAB', pattern: 'AAAAB' },
  { label: 'Palindromes', text: 'BABCBABCBACCBA', pattern: 'BCB' },
];

export const MAX_TEXT = 30;
export const MAX_PATTERN = 12;
export const MAX_MANACHER_TEXT = 20;
