import { LessonDto } from '../../models/lesson';

/** Lessons for: interview topics, hybrid sorts, strings, dynamic programming. */
export const LESSONS_F: Readonly<Record<string, LessonDto>> = {
  // ── Interview favourites ──────────────────────────────────
  quickselect: {
    topicId: 'quickselect',
    concept:
      'Quickselect finds the k-th smallest value without sorting the whole list. It splits the list around a pivot like quick sort, then keeps only the side that contains the answer.',
    analogy:
      'Looking for the 3rd shortest person: split the group into "shorter" and "taller" than one person, send one group home, and repeat.',
    steps: [
      'Pick a pivot and move smaller values to its left.',
      'The pivot now has its final (sorted) index i.',
      'If i is the index you want, you are done.',
      'Otherwise continue only in the left or only in the right part.',
    ],
    example:
      '[7, 2, 9, 4], k = 2, pivot 4 → [2, 4, 9, 7]. The pivot is at index 1 = k − 1 → the answer is 4.',
    whenToUse: ['Median or percentile of a list', 'Top k when the order inside does not matter'],
    pitfalls: [
      'O(n²) when the pivots are bad (sorted input with the last element as pivot) – use a random pivot',
      'It reorders the list',
    ],
  },
  'binary-search-answer': {
    topicId: 'binary-search-answer',
    concept:
      'Some questions ask for the smallest value that "works". If every larger value works too, you can guess a value, check it, and throw away half of the possibilities – a binary search over answers instead of over an array.',
    analogy:
      'Finding the smallest box that fits all your books: try a middle size; if it fits, try smaller, otherwise bigger.',
    steps: [
      'Find a range that surely contains the answer: lo … hi.',
      'Write a check that says whether a value works.',
      'Test the middle value.',
      'Works → move hi down to it. Fails → move lo just above it.',
      'When lo = hi, that value is the answer.',
    ],
    example:
      'Weights 3, 2, 2, 4, 1, 4 in 3 days: capacity 6 works (3+2 | 2+4 | 1+4), capacity 5 needs 4 days → answer 6.',
    whenToUse: [
      '"Minimise the maximum" or "maximise the minimum" questions',
      'When checking a value is easy but computing the best one is not',
    ],
    pitfalls: [
      'It only works if the check flips from no to yes exactly once',
      'Choosing lo below the heaviest package breaks the check',
    ],
  },
  'merge-intervals': {
    topicId: 'merge-intervals',
    concept:
      'Given time spans such as meetings, merge the ones that overlap into bigger blocks. After sorting by start time, each interval only has to be compared with the last block.',
    analogy:
      'Colouring the busy hours in a calendar: overlapping meetings become one coloured block.',
    steps: [
      'Sort the intervals by their start.',
      'Start the first block with the first interval.',
      'Next interval starts before the block ends? Extend the block if needed.',
      'Otherwise close the block and open a new one.',
    ],
    example: '1–3, 2–6, 8–10 → 2 ≤ 3 so 1–6 → 8 > 6 so a new block → 1–6, 8–10.',
    whenToUse: ['Calendars and bookings', 'Combining ranges of IP addresses, pages or lines'],
    pitfalls: [
      'Forgetting max(): a later interval may end earlier than the block',
      'Deciding whether touching ends (1–4, 4–5) count as overlapping',
    ],
  },
  'trapping-rain': {
    topicId: 'trapping-rain',
    concept:
      'Walls of different heights stand side by side and it rains. The water above a spot reaches up to the lower of the highest wall to its left and the highest wall to its right. Two pointers compute this in one pass.',
    analogy: 'A bathtub only fills up to its lower rim.',
    steps: [
      'Put one pointer at each end and remember the highest wall seen from each side.',
      'Work on the side whose highest wall is lower – that side decides the water level.',
      'Water at the spot = that highest wall − height of the spot.',
      'Move that pointer inward and repeat until the pointers meet.',
    ],
    example: 'Heights 3, 0, 2: at the middle spot min(3, 2) − 0 = 2 units of water.',
    whenToUse: [
      'Classic two-pointer practice',
      'Whenever a value depends on maxima from both sides',
    ],
    pitfalls: [
      'Moving the pointer on the higher side gives wrong levels',
      'The first and last wall never hold water',
    ],
  },
  'reverse-k-group': {
    topicId: 'reverse-k-group',
    concept:
      'Cut a linked list into groups of k nodes and reverse each group by turning its arrows around. A shorter group at the end stays unchanged.',
    analogy: 'A train where every block of k wagons is turned around, then coupled together again.',
    steps: [
      'Check that k nodes are still available.',
      'Point the first node of the group at the node after the group.',
      'Turn the other arrows of the group around one by one.',
      'Connect the part before the group to its new first node.',
      'Continue with the next group.',
    ],
    example: '1→2→3→4→5 with k = 2 → 2→1→4→3→5.',
    whenToUse: ['Practising pointer manipulation', 'Swapping neighbouring nodes (k = 2)'],
    pitfalls: [
      'Overwriting next before saving it loses the rest of the list',
      'Reversing the short rest at the end by mistake',
    ],
  },
  'lfu-cache': {
    topicId: 'lfu-cache',
    concept:
      'An LFU cache keeps the items that are used most often. When it is full, the item with the lowest use count is thrown out; among equals, the one that was unused for longest. Lists per use count make every operation O(1).',
    analogy:
      'A shop with little shelf space removes the product that was sold least often, not the one sold least recently.',
    steps: [
      'Keep a hash map from key to value and use count.',
      'Keep one list of keys for every use count, oldest first.',
      'Each use moves the key to the list of the next count.',
      'Remember the smallest count in use (minFreq).',
      'When full, remove the first key of the minFreq list.',
    ],
    example:
      'Capacity 2: put A, put B, get A, put C → B was used once and A twice, so B is evicted.',
    whenToUse: [
      'Caches where some items stay popular for a long time',
      'A design interview follow-up to the LRU cache',
    ],
    pitfalls: [
      'Items that were popular long ago can block the cache',
      'Forgetting to reset minFreq to 1 after inserting a new key',
    ],
  },
  'running-median': {
    topicId: 'running-median',
    concept:
      'Numbers arrive one by one and after each one you want the median. Keep the smaller half in a max-heap and the larger half in a min-heap; the middle values are then always on top.',
    analogy:
      'Two teams sorted by height stand back to back: the tallest of the short team and the shortest of the tall team are in the middle.',
    steps: [
      'Put the new number into the half it belongs to.',
      'If one half has too many numbers, move its top to the other half.',
      'Odd count: the median is the top of the bigger half.',
      'Even count: the median is the average of both tops.',
    ],
    example: '5 → 5; then 15 → (5 + 15) / 2 = 10; then 1 → 5.',
    whenToUse: ['Live statistics', 'Medians of a sliding window (with lazy deletion)'],
    pitfalls: [
      'Letting the halves differ by more than one element',
      'Many languages only offer a min-heap – store negated values for the max-heap',
    ],
  },
  'top-k': {
    topicId: 'top-k',
    concept:
      'To find the k largest of many values, keep only k candidates in a min-heap. Its top is the weakest candidate: a new value must beat it to get in.',
    analogy: 'A high-score list with k places: a new score only has to beat the last place.',
    steps: [
      'Fill the heap with the first k values.',
      'Compare every further value with the top of the heap.',
      'Larger: remove the top and insert the new value.',
      'Otherwise ignore it.',
      'At the end the heap holds the answer.',
    ],
    example: 'k = 2, values 4, 9, 7: heap {4, 9} → 7 > 4 → heap {7, 9}.',
    whenToUse: [
      'Huge or endless streams – memory stays O(k)',
      'Best sellers, longest queries, trending words',
    ],
    pitfalls: [
      'Using a max-heap for the k largest: you need the weakest on top',
      'For small inputs sorting is simpler and fast enough',
    ],
  },

  // ── Hybrid sorts ──────────────────────────────────────────
  'three-way-quick': {
    topicId: 'three-way-quick',
    concept:
      'A quick sort that splits into three parts: smaller, equal and larger than the pivot. The equal part is finished at once, so lists with many duplicates are sorted very quickly.',
    analogy:
      'Sorting mail into "before Main Street", "Main Street" and "after Main Street": the middle pile needs no more work.',
    steps: [
      'Take the first value as pivot.',
      'Walk through the range: smaller values go to the front, larger ones to the back.',
      'Equal values stay in the middle.',
      'Sort only the front and the back part in the same way.',
    ],
    example: '[5, 3, 5, 8, 5] with pivot 5 → [3 | 5, 5, 5 | 8] – sorted after one pass.',
    whenToUse: ['Data with many equal keys (ages, grades, countries)'],
    pitfalls: [
      'After swapping a value from the back, check it before moving on',
      'Still O(n²) for bad pivots when all values differ',
    ],
  },
  'dual-pivot': {
    topicId: 'dual-pivot',
    concept:
      'Quick sort with two pivots p ≤ q. One pass splits the range into three parts: smaller than p, between p and q, and larger than q. Java sorts primitive arrays this way.',
    analogy:
      'Sorting clothes into small, medium and large in one go instead of twice into two piles.',
    steps: [
      'Use the first and the last value as pivots, the smaller one left.',
      'Move values below p to the left part and values above q to the right part.',
      'Everything else stays in the middle.',
      'Put both pivots between the parts.',
      'Sort the three parts.',
    ],
    example: '[4, 1, 6, 9, 7] → p = 4, q = 7 → [1 | 4 | 6 | 7 | 9].',
    whenToUse: ['Large arrays of numbers in memory'],
    pitfalls: ['Not stable', 'O(n²) for already sorted input with these pivots'],
  },
  introsort: {
    topicId: 'introsort',
    concept:
      'Introsort combines three sorts: quick sort for speed, insertion sort for tiny pieces, and heap sort as a safety net when quick sort goes wrong. It is fast on average and never worse than O(n log n).',
    analogy:
      'Taking the fast road, but switching to the reliable train as soon as the traffic jam gets too long.',
    steps: [
      'Allow a recursion depth of about 2 · log₂ n.',
      'Partition with the median of the first, middle and last value.',
      'Small ranges are finished with insertion sort.',
      'If the depth is used up, heap sort the rest of that range.',
    ],
    example:
      'n = 16 → depth limit 8. A balanced quick sort needs about 4 levels, so heap sort is rarely used.',
    whenToUse: ['General-purpose library sorts such as C++ std::sort'],
    pitfalls: ['Not stable', 'More code than any of its parts alone'],
  },
  timsort: {
    topicId: 'timsort',
    concept:
      'Timsort looks for parts that are already in order ("runs") and merges them like merge sort. Nearly sorted data is sorted in almost linear time, and equal values keep their order.',
    analogy: 'Tidying a shelf: books that already stand in order are moved as one block.',
    steps: [
      'Find the next ascending or descending run; reverse it if it goes down.',
      'Make short runs longer with insertion sort.',
      'Put the run on a stack.',
      'Merge neighbouring runs so that their sizes stay balanced.',
      'Merge the rest at the end.',
    ],
    example: '[1, 4, 7, 9 | 8, 6, 3] → runs 1–4–7–9 and (reversed) 3–6–8 → one merge → sorted.',
    whenToUse: [
      'Real-world data that is partly sorted',
      'Whenever a stable sort is needed (Python, Java objects, JavaScript)',
    ],
    pitfalls: ['Needs up to n/2 extra memory for merging', 'Tricky to implement correctly'],
  },

  // ── Strings ───────────────────────────────────────────────
  'aho-corasick': {
    topicId: 'aho-corasick',
    concept:
      'Aho-Corasick finds many words in a text in a single pass. All words are stored in a trie, and "fail links" tell where to continue when the next letter does not fit – the idea of KMP for several patterns.',
    analogy:
      'A proof-reader who knows all forbidden words by heart and reads the page once, instead of once per word.',
    steps: [
      'Insert all patterns into a trie.',
      'Level by level, link each node to the longest suffix that is also in the trie.',
      'Read the text letter by letter and move through the trie.',
      'No child for the letter? Follow fail links until one fits.',
      'Report all patterns that end at the current node.',
    ],
    example:
      'Patterns he, she, hers in "ushers": she and he end at the same letter, hers two letters later.',
    whenToUse: ['Word filters and virus scanners', 'Searching thousands of keywords at once'],
    pitfalls: [
      'Forgetting patterns that end through a fail link (he inside she)',
      'Large alphabets need a lot of memory for child tables',
    ],
  },
  'suffix-array': {
    topicId: 'suffix-array',
    concept:
      'A suffix array lists the start positions of all endings of a text in alphabetical order. Any word of the text can then be found with a binary search.',
    analogy: 'The index of a book: all places, sorted, so you can jump to the right page.',
    steps: [
      'Sort the suffixes by their first letter.',
      'Use those ranks to sort by the first 2 letters, then 4, 8 …',
      'Stop when all ranks are different.',
      'To find a word, binary search for the first suffix that is not smaller.',
      'All matches stand next to each other.',
    ],
    example: '"banana" → a(5), ana(3), anana(1), banana(0), na(4), nana(2) → [5, 3, 1, 0, 4, 2].',
    whenToUse: ['Many searches in one fixed text', 'Longest repeated substring, DNA analysis'],
    pitfalls: [
      'Sorting whole suffixes directly is O(n² log n)',
      'The text must not change afterwards',
    ],
  },
  'string-hashing': {
    topicId: 'string-hashing',
    concept:
      'Turn a string into a number (its hash). With hashes of all beginnings stored, the hash of any substring takes one small calculation, so two substrings can be compared in constant time.',
    analogy: 'Comparing two documents by their fingerprints instead of reading both.',
    steps: [
      'Read the letters as digits of a number in some base, modulo a prime.',
      'Store the hash of every prefix and the powers of the base.',
      'hash(l, r) = H[r + 1] − H[l] · base^(length).',
      'Different hashes: surely different. Equal hashes: almost surely equal.',
    ],
    example: 'Base 31: "ab" = 1 · 31 + 2 = 33, "ba" = 2 · 31 + 1 = 63.',
    whenToUse: ['Comparing many substrings', 'Finding repeated parts or palindromes'],
    pitfalls: [
      'A small modulus causes collisions – use a large prime or two of them',
      'The subtraction can become negative: add the modulus',
    ],
  },

  // ── Dynamic programming ───────────────────────────────────
  tsp: {
    topicId: 'tsp',
    concept:
      'The travelling salesman wants the shortest round trip through all cities. Instead of trying all orders, remember for each SET of visited cities and each last city only the cheapest way. The set is stored as bits of a number.',
    analogy:
      'Planning errands: once you know the best way to do shops A, B and C ending at C, the order inside no longer matters.',
    steps: [
      'Start in city A with cost 0.',
      'Go through the sets of cities from small to large.',
      'For each set and last city, try every possible city before it.',
      'Keep the cheapest cost and remember the choice.',
      'Add the way home and read the tour backwards.',
    ],
    example: '3 cities with distances AB 10, BC 35, AC 15: A→B→C→A = 10 + 35 + 15 = 60.',
    whenToUse: ['Up to about 20 places', 'Any "visit a set in the best order" problem'],
    pitfalls: [
      'Memory grows with 2ⁿ · n',
      'For more cities use heuristics; no fast exact method is known',
    ],
  },
  'tree-dp': {
    topicId: 'tree-dp',
    concept:
      'Dynamic programming on a tree solves every subtree once, from the leaves to the root. Here: choose nodes with the largest total value so that no parent and child are both chosen.',
    analogy: 'Inviting employees to a party so that nobody has to meet their direct boss.',
    steps: [
      'Visit the children first (post-order).',
      'take = own value + the "skip" values of all children.',
      'skip = for each child the better of take and skip.',
      'The answer is the better of the two at the root.',
    ],
    example: 'Root 3 with children 4 and 5: take = 3, skip = 4 + 5 = 9 → 9.',
    whenToUse: [
      'Independent sets, tree diameter, tree colouring',
      'Whenever an answer for a node follows from its children',
    ],
    pitfalls: [
      'Skipping a node does not force you to take its children',
      'Very deep trees can overflow the recursion stack',
    ],
  },
  'digit-dp': {
    topicId: 'digit-dp',
    concept:
      'Digit DP counts numbers up to N with some property of their digits, without looking at each number. It builds numbers digit by digit and counts all free endings at once.',
    analogy:
      'Counting car plates smaller than yours: fix the first differing character, and everything after it is free.',
    steps: [
      'Count how many strings of p free digits have digit sum s.',
      'Walk over the digits of N from the left.',
      'Put a smaller digit there: the remaining digits are free – add the stored count.',
      'Then keep the digit of N itself and go on.',
      'Finally check N itself.',
    ],
    example: 'Digit sum 2 up to 20: 2, 11, 20 → 3 numbers.',
    whenToUse: ['Counting numbers in a huge range', 'Conditions on digits (sum, no 4, no repeats)'],
    pitfalls: ['Forgetting to count N itself', 'For a range L … R compute count(R) − count(L − 1)'],
  },
  'egg-drop': {
    topicId: 'egg-drop',
    concept:
      'You have a few eggs and a building. From some floor on, eggs break. How many drops do you need in the worst case to find that floor? DP tries every first floor and assumes the worse outcome.',
    analogy: 'Testing how much weight a shelf can hold when you own only two test plates.',
    steps: [
      'With one egg you must go up floor by floor.',
      'For more eggs, try every floor x for the first drop.',
      'Egg breaks: one egg less, x − 1 floors below.',
      'Egg survives: same eggs, the floors above.',
      'Take the worse case for each x, and the best x overall.',
    ],
    example:
      '2 eggs, 6 floors: drop from 3; breaks → at most 2 more, survives → at most 2 more → 3 drops.',
    whenToUse: ['Learning minimax DP', 'Finding limits with a restricted number of failed tests'],
    pitfalls: [
      'Using the average instead of the worst case',
      'Plain binary search can run out of eggs',
    ],
  },
  'burst-balloons': {
    topicId: 'burst-balloons',
    concept:
      'Bursting a balloon pays the product of its number and its two neighbours. To earn the most, think backwards: decide which balloon of a range bursts last. Then the left and the right part are independent.',
    analogy: 'Planning a demolition from the last wall standing instead of the first one to fall.',
    steps: [
      'Put a 1 at both ends of the row.',
      'Solve short ranges first, then longer ones.',
      'For each range try every balloon as the last one.',
      'Coins = best left + left wall · balloon · right wall + best right.',
      'Keep the maximum.',
    ],
    example: '[1, 5]: burst 1 first (1·1·5 = 5), then 5 (1·5·1 = 5) → 10 coins.',
    whenToUse: ['Learning interval DP', 'Problems where removing items changes the neighbours'],
    pitfalls: [
      'Choosing the first balloon makes the parts depend on each other',
      'Greedy (smallest first) does not always win',
    ],
  },
};
