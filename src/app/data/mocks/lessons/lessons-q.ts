import { LessonDto } from '../../models/lesson';

/** Lessons for: sorting, hashing, systems, strings and dp additions. */
export const LESSONS_Q: Readonly<Record<string, LessonDto>> = {
  'external-merge-sort': {
    topicId: 'external-merge-sort',
    concept:
      'External merge sort sorts data that is far bigger than memory, such as a database table on disk. It first cuts the data into memory-sized pieces, sorts each piece and writes it back as a sorted run. Then it merges k runs at a time, reading each run from front to back, until one sorted run is left. What counts is the number of passes over the disk, not the comparisons.',
    analogy:
      'Sorting a library’s whole card catalogue on one small desk: sort one desk-full of cards at a time into piles, then merge a few piles at once by always taking the smallest top card.',
    steps: [
      'Read the next M records (as many as fit in memory), sort them in memory and write them out as one sorted run.',
      'Repeat until the input is used up: ⌈n / M⌉ runs after one pass.',
      'Merge k runs at a time: put the first record of each run into a min-heap.',
      'Pop the smallest record, append it to the output run and refill the heap from the run it came from.',
      'Each merge pass divides the number of runs by k; repeat until one run is left.',
    ],
    example:
      '20 records, M = 4, k = 3: phase 1 makes ⌈20 / 4⌉ = 5 runs. The first merge pass turns them into ⌈5 / 3⌉ = 2 runs, the second into 1. That is 3 passes = 1 + ⌈log3(5)⌉, so every record is read 3 times and written 3 times: 60 reads and 60 writes.',
    whenToUse: [
      'Data bigger than memory: database ORDER BY, index building, sort-merge joins',
      'Big-data jobs (MapReduce sorts its map output this way)',
      'Any slow storage where reading in long sequential runs is cheap',
    ],
    pitfalls: [
      'Counting comparisons instead of disk passes – the disk dominates the time',
      'A fan-in k larger than the memory: every run needs a buffer in memory',
      'Small runs make many merge passes; bigger memory or replacement selection makes longer runs',
    ],
  },
  'cuckoo-hashing': {
    topicId: 'cuckoo-hashing',
    concept:
      'Cuckoo hashing gives every key exactly two possible homes, one in each of two tables. A lookup checks just those two slots, so it is O(1) even in the worst case. To insert, the key takes its first home; if that is taken, it kicks the old key out, and the old key moves to its other home, possibly kicking another one. If the kicks go round in a circle, the tables are rebuilt with new hash functions.',
    analogy:
      'A cuckoo chick pushes the other eggs out of the nest – and in cuckoo hashing the pushed-out egg simply moves to its one other nest.',
    steps: [
      'Compute h1(x) for table T1 and h2(x) for table T2.',
      'If T1[h1(x)] is empty, put x there and stop.',
      'Otherwise swap x with the key in that slot: the kicked-out key now needs a home.',
      'Send the kicked-out key to its home in the other table and repeat.',
      'After too many kicks (or a circle), rehash: bigger tables, new hash functions, insert every key again.',
      'Lookup and delete only ever check T1[h1(x)] and T2[h2(x)].',
    ],
    example:
      'm = 7, h1(x) = x mod 7, h2(x) = ⌊x / 7⌋ mod 7. 53 sits in T1[4]. Inserting 67: h1(67) = 4 is taken, so 67 takes the slot and kicks 53 out. 53’s other home is T2[⌊53 / 7⌋ mod 7] = T2[0], which is free – done after 1 kick.',
    whenToUse: [
      'Lookups that must be fast in the worst case (network switches, routers)',
      'Read-heavy tables where inserts are rarer',
      'Cuckoo filters: a compact alternative to Bloom filters that also supports delete',
    ],
    pitfalls: [
      'Above about 50 % load (two tables) inserts start to fail and rehash often',
      'An insert can loop for ever without a kick limit or circle check',
      'Two hash functions that are related (or keys that collide in both) force rehashes',
    ],
  },
  'reservoir-sampling': {
    topicId: 'reservoir-sampling',
    concept:
      'Reservoir sampling keeps a fair random sample of k items from a stream in one pass, without knowing how long the stream is. The first k items fill the reservoir; after that, item i enters with chance k / i and replaces a random slot. At every moment, each item seen so far is in the sample with the same chance k / i.',
    analogy:
      'A raffle where tickets keep arriving: you hold k winning tickets, and each new ticket gets a fair shot at stealing one of the places, so nobody who came early or late is favoured.',
    steps: [
      'Put items 1 … k straight into the k slots.',
      'For item i > k, draw a random whole number j from 1 to i.',
      'If j ≤ k, item i replaces the item in slot j; otherwise item i is dropped.',
      'Item i got in with chance k / i; an item already in stays with chance 1 − 1/i, so its chance also becomes k / i.',
      'When the stream ends after n items, every item is in the sample with chance k / n.',
    ],
    example:
      'k = 3 and the 4th item arrives: it gets in with chance 3/4. An item that was in the sample (chance 3/3) stays unless j picks its slot: 3/3 × 3/4 = 3/4. Over 1000 runs on a stream of 12 items, each item is kept about 1000 × 3/12 = 250 times.',
    whenToUse: [
      'Sampling log lines, events or rows from a stream or a huge file in one pass',
      'When the total count is unknown or too big to store',
      'Random sampling in databases and distributed systems (with weighted variants)',
    ],
    pitfalls: [
      'Drawing j from 1 to k instead of 1 to i makes late items far too likely',
      'Off-by-one errors between 0- and 1-based indexes change the chances',
      'The sample is fair only if the random numbers are fair and independent',
    ],
  },
  'suffix-automaton': {
    topicId: 'suffix-automaton',
    concept:
      'A suffix automaton is the smallest machine that recognises every substring of a text: every path from the root spells a substring, and every substring has exactly one path. It is built online, one letter at a time, and has at most 2n − 1 states. Each state groups substrings that end at the same places; suffix links point from a state to the state of its next shorter ending.',
    analogy:
      'A railway map of all routes through a text: every trip you can make from the central station spells a piece of the text, and stations shared by many routes keep the map small.',
    steps: [
      'Start with the root state (length 0). For each new letter c, add a state cur with len = len(last) + 1.',
      'Walk from last up the suffix links, adding a c-edge to cur on every state that has none.',
      'If the walk passes the root, cur links to the root.',
      'Otherwise let q be the target of the c-edge found. If len(q) = len(p) + 1, cur links to q.',
      'Else clone q with len(p) + 1, move the c-edges of the walk from q to the clone, and link q and cur to the clone.',
      'Distinct substrings = Σ len(v) − len(link(v)); a substring check follows its letters from the root.',
    ],
    example:
      '"abcbc" gives 8 states, 2 of them clones (when the second b and the second c arrive), and 9 edges. Adding up len(v) − len(link(v)) gives 12 distinct substrings. "cbc" is found by the walk 0 → 7 → 4 → 6.',
    whenToUse: [
      'Counting distinct substrings, or the longest repeated substring',
      'Many substring queries on one text (O(length of the query) each)',
      'Longest common substring of two strings, in linear time',
    ],
    pitfalls: [
      'Forgetting to clone (or to copy the clone’s edges and link) breaks the automaton',
      'States are not positions in the text – a state stands for a group of substrings',
      'The alphabet size matters for memory: maps per state for large alphabets',
    ],
  },
  'convex-hull-trick': {
    topicId: 'convex-hull-trick',
    concept:
      'The convex hull trick speeds up DPs of the form dp[i] = min over j of (m_j · x_i + b_j). Every earlier state j becomes a straight line, and dp[i] needs the lowest line at x_i. Only lines on the lower hull can ever be lowest, so a deque keeps just those. When slopes and queries are monotone, each line is added and removed once: O(n) instead of O(n²).',
    analogy:
      'A taxi price comparison: every company is a line (start fee + price per km). For any trip length only the cheapest company matters, and a company that is never the cheapest for any length can be crossed off for good.',
    steps: [
      'Rewrite the DP so the part that depends on j is a line: m_j · x + b_j.',
      'Query x_i: while the second line of the deque is not higher at x_i, pop the front.',
      'dp[i] = the front line at x_i plus the parts that only depend on i.',
      'Add line i: while the last line is hidden by its neighbours (the new line crosses the second-last one no later), pop the back.',
      'Push the new line at the back.',
    ],
    example:
      'Frog jumps, cost (h[i] − h[j])² + C with h = 1 3 4 5 10 11 12 13 and C = 5. Line j: m = −2·h[j], b = dp[j] + h[j]². At x = 13 the front line L5 gives −20·13 + 148 = −112, so dp[8] = −112 + 169 + 5 = 62 – the same as the plain O(n²) DP.',
    whenToUse: [
      'DP transitions that are a product of something of i and something of j',
      'Monotone slopes and queries: a deque, O(n)',
      'Any order: binary search on the hull or a Li Chao tree, O(n log n)',
    ],
    pitfalls: [
      'The deque version needs sorted slopes and sorted queries',
      'Intersection tests in floating point can be wrong – compare cross products of integers',
      'Mixing up min and max (lower versus upper hull) flips every comparison',
    ],
  },
};
