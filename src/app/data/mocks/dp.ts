/** Deterministic default inputs for the dynamic-programming visualizer. */
export const DP_DEFAULT_INPUT = {
  n: 10,
  a: 'ABCBDAB',
  b: 'BDCABA',
  weights: [1, 3, 4, 5],
  values: [1, 4, 5, 7],
  capacity: 7,
  coins: [1, 3, 4],
  amount: 10,
  seq: [10, 9, 2, 5, 3, 7, 101, 18, 4, 20],
  dims: [10, 30, 5, 60, 10],
  prices: [1, 5, 8, 9, 10, 17, 17, 20],
  set: [3, 34, 4, 12, 5, 2],
  target: 9,
  partition: false,
  grid: [
    [1, 3, 1, 2],
    [1, 5, 1, 4],
    [4, 2, 1, 3],
    [2, 6, 2, 1],
  ],
  text: 'applepenapple',
  dict: ['apple', 'pen', 'app', 'le'],
} as const;

/** Longest palindromic subsequence reads `a`; a string with a clear 7-letter answer. */
export const DP_LPS_STRING = { a: 'BBABCBCAB' } as const;

/** Edit distance reads `a`/`b` too but has a more telling classic pair. */
export const DP_EDIT_DISTANCE_STRINGS = { a: 'KITTEN', b: 'SITTING' } as const;
