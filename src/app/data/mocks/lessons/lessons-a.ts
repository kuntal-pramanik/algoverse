import { LessonDto } from '../../models/lesson';

/** Lessons for new topics in: sorting, searching, techniques. */
export const LESSONS_A: Readonly<Record<string, LessonDto>> = {
  // ── Sorting ───────────────────────────────────────────────
  comb: {
    topicId: 'comb',
    concept:
      'Comb sort is bubble sort with a gap. Instead of only comparing neighbours, it compares elements that are "gap" positions apart and shrinks the gap by a factor of about 1.3 each pass, until it becomes a normal bubble sort.',
    analogy:
      'Like combing tangled hair: first a wide-toothed comb for the big knots, then finer and finer combs.',
    steps: [
      'Start with gap = n.',
      'Shrink the gap: gap = ⌊gap / 1.3⌋ (never below 1).',
      'Compare every pair a[i] and a[i + gap]; swap if the left one is bigger.',
      'Repeat until a pass with gap 1 makes no swaps.',
    ],
    example:
      '[8, 4, 1, 3], gap 3 → compare 8↔3 → swap → [3, 4, 1, 8] → gap 2 → 3↔1 swap → [1, 4, 3, 8] → gap 1 → 4↔3 swap → [1, 3, 4, 8].',
    whenToUse: [
      'A simple improvement over bubble sort',
      'Lists with small values stuck near the end ("turtles")',
    ],
    pitfalls: [
      'Still O(n²) in the worst case',
      'A shrink factor far from 1.3 makes it slower',
      'Not stable',
    ],
  },
  gnome: {
    topicId: 'gnome',
    concept:
      'Gnome sort walks along the list. If the current pair is in order it steps forward; if not, it swaps the pair and steps back to re-check. It is insertion sort written as one simple loop.',
    analogy:
      'A garden gnome sorting flower pots: swap two pots that are out of order and step back to check again, otherwise walk on.',
    steps: [
      'Start at index 0.',
      'If at the start or a[i − 1] ≤ a[i], move forward.',
      'Otherwise swap a[i − 1] and a[i] and move one step back.',
      'Stop when you walk off the end of the list.',
    ],
    example:
      '[3, 1, 2] → 3 > 1 swap, step back → [1, 3, 2] → forward → 3 > 2 swap, step back → [1, 2, 3] → walk to the end.',
    whenToUse: ['Teaching – the whole algorithm is one loop', 'Tiny or almost-sorted lists'],
    pitfalls: ['O(n²) on random data', 'Forgetting the i = 0 case makes it read a[−1]'],
  },
  'odd-even': {
    topicId: 'odd-even',
    concept:
      'Odd-even sort (brick sort) alternates two phases: compare-and-swap every pair starting at an odd index, then every pair starting at an even index. Pairs inside a phase never overlap, so they could all run at the same time.',
    analogy:
      'Like a row of people where, on each whistle, alternating neighbours compare heights and swap places simultaneously.',
    steps: [
      'Odd phase: compare (1,2), (3,4), (5,6)… and swap out-of-order pairs.',
      'Even phase: compare (0,1), (2,3), (4,5)… and swap out-of-order pairs.',
      'Repeat both phases.',
      'Stop when a full round makes no swaps.',
    ],
    example:
      '[4, 3, 2, 1] → odd phase: 3↔2 → [4, 2, 3, 1] → even phase: 4↔2, 3↔1 → [2, 4, 1, 3] → … → [1, 2, 3, 4].',
    whenToUse: ['Parallel processors / sorting networks', 'Explaining parallel sorting'],
    pitfalls: [
      'O(n²) on a single processor',
      'Both phases are needed – one phase alone never finishes',
    ],
  },
  'cycle-sort': {
    topicId: 'cycle-sort',
    concept:
      'Cycle sort works out exactly where each value belongs by counting how many values are smaller than it, then writes it straight there. The value it replaces is placed the same way, until the cycle comes back to the start.',
    analogy:
      'Like seating guests by ticket number: walk each guest directly to their seat and take the person sitting there to their own seat.',
    steps: [
      'Take item = a[start].',
      'Count the values smaller than item to its right – that count gives its final position.',
      'Skip past equal values so duplicates get different positions.',
      'Write item there and pick up the value that was displaced.',
      'Repeat until the position comes back to start, then move start forward.',
    ],
    example:
      '[3, 1, 2] → 3 has two smaller values → goes to index 2; 2 comes back → one smaller value → index 1; 1 comes back → index 0 → [1, 2, 3].',
    whenToUse: [
      'When every memory write is expensive (EEPROM, flash)',
      'Finding the minimum number of swaps to sort',
    ],
    pitfalls: [
      'Always O(n²) comparisons',
      'Duplicates need the "skip equal values" step or it loops forever',
    ],
  },
  pancake: {
    topicId: 'pancake',
    concept:
      'Pancake sort is allowed only one move: flip the top k items of the stack (reverse a prefix). It finds the largest unsorted pancake, flips it to the top, then flips it down to the bottom of the unsorted part.',
    analogy:
      'A cook with a spatula sorting a stack of pancakes by size – they can only slide the spatula in and flip everything above it.',
    steps: [
      'Look at the unsorted top part of size s.',
      'Find the index m of its largest value.',
      'flip(m) brings that value to the top.',
      'flip(s − 1) sends it to the bottom of the unsorted part.',
      'Shrink s by one and repeat.',
    ],
    example: '[2, 3, 1] → max 3 at index 1 → flip(1) → [3, 2, 1] → flip(2) → [1, 2, 3].',
    whenToUse: [
      'Puzzles where only prefix reversals are allowed',
      'Problems about reversals in genome rearrangement',
    ],
    pitfalls: [
      'Up to 2n flips, each costing O(n)',
      'Skip the flips when the max is already in place',
    ],
  },
  bucket: {
    topicId: 'bucket',
    concept:
      'Bucket sort splits the value range into equal buckets, drops every number into its bucket, sorts each small bucket, and joins the buckets in order. If the values are spread evenly, every bucket stays tiny.',
    analogy:
      'Sorting mail: first throw letters into pigeonholes by postcode area, then tidy each pigeonhole.',
    steps: [
      'Find the minimum and maximum and choose k buckets.',
      'Bucket of x = ⌊(x − min) · k / (max − min + 1)⌋.',
      'Sort each bucket (insertion sort is fine – they are small).',
      'Concatenate bucket 0, bucket 1, … bucket k − 1.',
    ],
    example:
      '[42, 7, 25, 3, 38] with 2 buckets (3–22, 23–42) → [7, 3] and [42, 25, 38] → [3, 7] + [25, 38, 42].',
    whenToUse: [
      'Uniformly distributed numbers or floats in a known range',
      'External sorting by ranges',
    ],
    pitfalls: [
      'Clustered data puts everything in one bucket → O(n²)',
      'Needs extra memory for the buckets',
    ],
  },

  // ── Searching ─────────────────────────────────────────────
  'fibonacci-search': {
    topicId: 'fibonacci-search',
    concept:
      'Fibonacci search narrows a sorted array like binary search, but it splits the range at Fibonacci-number distances instead of the middle. It only needs addition and subtraction, which once made it cheaper than dividing by two.',
    analogy:
      'Like guessing a page in a book by jumping in Fibonacci-sized chunks (13, then 8, then 5 pages) and shrinking the jump each time.',
    steps: [
      'Find the smallest Fibonacci number fibM ≥ n (with fibM1, fibM2 the two before it).',
      'Probe i = min(offset + fibM2, n − 1).',
      'If a[i] < target: cut off the left part and step down one Fibonacci number.',
      'If a[i] > target: step down two Fibonacci numbers.',
      'Stop when found or when the Fibonacci numbers run out.',
    ],
    example:
      'n = 10 → fibM = 13, fibM2 = 5 → probe index 4; if too small, offset = 4 and the next probe uses fibM2 = 3.',
    whenToUse: [
      'Sorted arrays where division is expensive',
      'Large arrays where nearby probes are cheaper to read',
    ],
    pitfalls: [
      'Needs sorted input',
      'Easy to get the Fibonacci updates wrong – trace them carefully',
    ],
  },
  bounds: {
    topicId: 'bounds',
    concept:
      'Lower bound is the first index whose value is ≥ x; upper bound is the first index whose value is > x. Both are binary searches on a half-open range [lo, hi), and their difference tells you how many times x appears.',
    analogy:
      'Finding where a name would go in a sorted class list: the first slot for "Lee" and the first slot after every "Lee".',
    steps: [
      'Start with lo = 0, hi = n (hi = n means "past the end").',
      'mid = ⌊(lo + hi) / 2⌋.',
      'Lower bound: if a[mid] < x go right (lo = mid + 1), else hi = mid.',
      'Upper bound: same, but go right while a[mid] ≤ x.',
      'count = upper − lower; lower is also the insertion point.',
    ],
    example: '[2, 4, 4, 4, 7], x = 4 → lower = 1, upper = 4 → 4 appears 4 − 1 = 3 times.',
    whenToUse: [
      'Counting occurrences in sorted data',
      'Finding insertion points (C++ lower_bound, Python bisect)',
    ],
    pitfalls: [
      'Mixing up < and ≤ swaps lower and upper bound',
      'Using hi = n − 1 with the half-open loop misses the end',
    ],
  },

  // ── Array techniques ──────────────────────────────────────
  'two-pointers': {
    topicId: 'two-pointers',
    concept:
      'Two pointers keeps one index at each end of the array and moves them towards each other. Each move rules out many possibilities at once, turning an O(n²) "check every pair" search into a single O(n) pass.',
    analogy:
      'Two people searching a sorted bookshelf from opposite ends, each stepping in only when it can no longer help.',
    steps: [
      'Put l at the start and r at the end.',
      'Look at the pair (a[l], a[r]).',
      'Pair sum: too small → l++; too big → r−−; equal → done.',
      'Container: move whichever wall is shorter.',
      'Stop when the pointers meet.',
    ],
    example:
      '[1, 3, 4, 6, 8], target 10 → 1 + 8 = 9 too small → l++ → 3 + 8 = 11 too big → r−− → 3 + 6 = 9 → l++ → 4 + 6 = 10 ✓.',
    whenToUse: [
      'Pair / triplet sums in sorted arrays',
      'Palindromes, merging, removing duplicates in place',
    ],
    pitfalls: ['Pair sum needs sorted input', 'Moving the wrong pointer skips the answer'],
  },
  'sliding-window': {
    topicId: 'sliding-window',
    concept:
      'A sliding window is a range [left, right] that moves along the array. When it moves, you update its summary (sum, counts, last positions) using only the element entering and the element leaving, instead of recomputing everything.',
    analogy:
      'Looking at a long train through a window: as it slides by, one carriage appears and one disappears.',
    steps: [
      'Build the first window.',
      'Fixed size k: add a[i], subtract a[i − k].',
      'Variable size: grow right; shrink left when the window breaks a rule (e.g. a repeated letter).',
      'Record the best window seen.',
    ],
    example:
      '[2, 1, 5, 1, 3], k = 3 → 2 + 1 + 5 = 8 → slide: 8 + 1 − 2 = 7 → slide: 7 + 3 − 1 = 9 → best 9.',
    whenToUse: [
      'Subarray / substring problems with a contiguous range',
      'Running averages, rate limiting',
    ],
    pitfalls: [
      'Off-by-one errors on the window edges',
      'Variable windows need a clear "shrink when…" rule',
    ],
  },
  'prefix-sum': {
    topicId: 'prefix-sum',
    concept:
      'A prefix-sum array P stores running totals: P[i] is the sum of the first i numbers. After building P once, the sum of any range a[l..r] is just P[r + 1] − P[l].',
    analogy:
      'A car odometer: to know how far you drove between two towns, subtract the readings instead of re-measuring the road.',
    steps: [
      'P[0] = 0.',
      'P[i] = P[i − 1] + a[i − 1] for i = 1..n.',
      'Sum of a[l..r] = P[r + 1] − P[l].',
    ],
    example: 'a = [3, 1, 4, 1] → P = [0, 3, 4, 8, 9] → sum(a[1..2]) = P[3] − P[1] = 8 − 3 = 5.',
    whenToUse: ['Many range-sum queries on a static array', '2-D versions for image and grid sums'],
    pitfalls: [
      'Forgetting the extra P[0] causes off-by-one bugs',
      'Updates are slow – use a Fenwick or segment tree instead',
    ],
  },
  kadane: {
    topicId: 'kadane',
    concept:
      "Kadane's algorithm finds the contiguous subarray with the largest sum in one pass. At each number it decides: is it better to extend the current run, or to start fresh here because the run so far is negative?",
    analogy:
      'A gambler who walks away from a losing streak and starts counting again from the next game.',
    steps: [
      'cur = best sum of a run ending at the current element.',
      'cur = max(x, cur + x).',
      'best = max(best, cur).',
      'Remember where the run started to report the subarray.',
    ],
    example: '[−2, 1, −3, 4, −1, 2] → cur: −2, 1, −2, 4, 3, 5 → best = 5 (subarray [4, −1, 2]).',
    whenToUse: ['Maximum subarray / best profit window', 'A first example of dynamic programming'],
    pitfalls: [
      'Starting best at 0 gives the wrong answer for all-negative arrays',
      'Track the start index separately if you need the range',
    ],
  },
  'dutch-flag': {
    topicId: 'dutch-flag',
    concept:
      'The Dutch national flag algorithm sorts an array of 0s, 1s and 2s in one pass using three pointers. Everything before low is 0, between low and mid is 1, after high is 2, and mid..high is still unknown.',
    analogy:
      'Sorting red, white and blue marbles in a tube by pushing reds to the front and blues to the back as you meet them.',
    steps: [
      'low = mid = 0, high = n − 1.',
      'If a[mid] = 0: swap with a[low]; low++, mid++.',
      'If a[mid] = 1: mid++.',
      'If a[mid] = 2: swap with a[high]; high−− (do not move mid).',
      'Stop when mid passes high.',
    ],
    example: '[2, 0, 1] → 2: swap with end → [1, 0, 2] → 1: mid++ → 0: swap with low → [0, 1, 2].',
    whenToUse: [
      'Three-way partitioning (quick sort with many duplicates)',
      'Sorting values with only three categories',
    ],
    pitfalls: [
      'Advancing mid after swapping with high skips an unchecked value',
      'Only works for three known values',
    ],
  },
  'monotonic-stack': {
    topicId: 'monotonic-stack',
    concept:
      'A monotonic stack keeps its values in sorted order (always increasing or always decreasing). When a new value would break the order, the values it pops have just found their answer, so each element is pushed and popped once.',
    analogy:
      'A queue of people looking right for someone taller: as soon as a taller person arrives, everyone shorter in the line has found theirs and leaves.',
    steps: [
      'Walk through the array from left to right.',
      'While the new value breaks the stack order, pop the top – the new value is its answer.',
      'Push the current index.',
      'Whatever is left on the stack has no answer (−1).',
    ],
    example:
      '[4, 5, 2, 10] → push 4 → 5 pops 4 (answer 5) → push 5, push 2 → 10 pops 2 and 5 → answers 4→5, 5→10, 2→10, 10→−1.',
    whenToUse: [
      'Next greater / smaller element',
      'Largest rectangle in a histogram, stock span, trapping rain water',
    ],
    pitfalls: [
      'Store indices, not values, when you need widths',
      'Getting < vs ≤ wrong mishandles equal values',
    ],
  },
};
