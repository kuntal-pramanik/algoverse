import { CounterexampleDto } from '../models/counterexample';

/** "Watch it fail" inputs, keyed by topic id (see catalog.ts). */
export const COUNTEREXAMPLES: Readonly<Record<string, CounterexampleDto>> = {
  quick: {
    topicId: 'quick',
    title: 'Already-sorted input',
    why: 'The pivot is always the last element. On sorted data that is the largest value, so every partition puts all the others on one side and peels off just one element. 14 items cost 13 + 12 + … + 1 = 91 comparisons – O(n²) instead of O(n log n). Real libraries pick a random or median-of-three pivot to avoid this.',
    values: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70],
  },
  'interpolation-search': {
    topicId: 'interpolation-search',
    title: 'One huge outlier',
    why: 'Interpolation search guesses the position from the values, assuming they are evenly spread. A single huge value (1000) squashes every guess to the far left, so it creeps forward one index at a time: 15 probes, where binary search needs only 4. Uneven data turns O(log log n) into O(n).',
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 1000],
    target: 15,
  },
  'greedy-coin': {
    topicId: 'greedy-coin',
    title: 'Coins 1, 3, 4 · pay 6',
    why: 'Greedy grabs the biggest coin first: 4, then 1 + 1 – three coins. But 3 + 3 pays 6 with only two. Taking the locally best coin is only safe for "canonical" systems like 1, 5, 10, 25; in general you need dynamic programming.',
    text: '1, 3, 4',
    amount: 6,
  },
  dijkstra: {
    topicId: 'dijkstra',
    title: 'A negative edge',
    why: 'Dijkstra finalises A at distance 1 before it ever looks at B. The edge B → A (−4) would make A = 4 − 4 = 0, but a finished vertex is never revisited, so A and everything reached through it (C) keep the wrong distance. Bellman-Ford handles negative edges.',
    text: 'S>A 1, S>B 4, B>A -4, A>C 1',
  },
  introsort: {
    topicId: 'introsort',
    title: 'A median-of-three killer',
    why: 'This order is built so that the median of the first, middle and last value is always the second largest. Each partition removes only two values, and plain quick sort would need n² steps. Watch introsort use up its depth limit and switch to heap sort.',
    values: [1, 2, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24],
  },
};
