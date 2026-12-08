import { LessonDto } from '../../models/lesson';

/** Lessons for new topics in: trees, linked lists, hashing. */
export const LESSONS_D: Readonly<Record<string, LessonDto>> = {
  fenwick: {
    topicId: 'fenwick',
    concept:
      'A Fenwick tree (binary indexed tree) stores partial sums in a plain array so you can get any prefix sum and update any value in O(log n). Cell i is responsible for a block of values ending at i whose length is the lowest set bit of i.',
    analogy:
      'Like a ledger with subtotals at every 1st, 2nd, 4th and 8th line: to total the first 13 lines you add three subtotals (8 + 4 + 1 lines) instead of 13 entries.',
    steps: [
      'lowbit(i) = i & −i is the value of the lowest 1-bit of i (e.g. lowbit(12) = 4).',
      'bit[i] stores the sum of a[i − lowbit(i) + 1 .. i].',
      'Prefix sum up to i: add bit[i], then remove the lowest bit (i ← i − lowbit(i)) until i = 0.',
      'Update a[i] by delta: add delta to bit[i], then i ← i + lowbit(i) until i > n.',
      'Range sum [l..r] = prefix(r) − prefix(l − 1).',
    ],
    example:
      'prefix(13): 13 = 1101₂ → bit[13] (a13) + bit[12] (a9..a12) + bit[8] (a1..a8) – three cells, one per set bit.',
    whenToUse: [
      'Many prefix / range-sum queries mixed with point updates',
      'Counting inversions or frequencies in competitive programming',
      'When a segment tree feels like too much code',
    ],
    pitfalls: [
      'Indices are 1-based – index 0 would loop forever',
      'Supports invertible operations like sums; min/max ranges need a segment tree',
      'Forgetting to add the delta (new − old), not the new value',
    ],
  },
  'b-tree': {
    topicId: 'b-tree',
    concept:
      'A B-tree is a balanced search tree whose nodes hold several sorted keys and have several children. Because each node is wide, the tree is very short, which keeps disk reads per lookup tiny. All leaves are always at the same depth.',
    analogy:
      'Like a library catalogue: a top drawer says "A–F | G–M | N–Z", the next drawer splits that range further, and only a few drawers lead you to the exact card.',
    steps: [
      'Each node has at most m − 1 keys (m = order) kept in sorted order.',
      'To search, scan the keys in a node; if not found, go into the child between the two keys around your value.',
      'To insert, walk down to the right leaf and put the key there in order.',
      'If the leaf now has too many keys, split it: the median key moves up into the parent, the halves become siblings.',
      'If the parent overflows too, split it as well; splitting the root adds a new level on top.',
    ],
    example:
      'Order 3 (max 2 keys): insert 10, 20 → [10 20]; insert 30 → [10 20 30] overflows → 20 moves up: root [20] with children [10] and [30].',
    whenToUse: [
      'Database and file-system indexes',
      'Data stored on disk or SSD where each read loads a whole block',
      'Ordered data needing range scans',
    ],
    pitfalls: [
      'Forgetting that splits can cascade all the way to the root',
      'Mixing up order (max children) and max keys (order − 1)',
      'Deletion is much harder: it needs borrowing and merging',
    ],
  },
  lca: {
    topicId: 'lca',
    concept:
      'The lowest common ancestor of two nodes is the deepest node that has both of them in its subtree (a node counts as its own ancestor). It answers questions like "where do these two family branches meet?" or "how far apart are two nodes?".',
    analogy:
      'Two cousins tracing their family trees upward: the first shared grandparent they reach is the lowest common ancestor.',
    steps: [
      'Recursive: if the node is null return null; if it is one of the targets, return it.',
      'Ask the left and right subtrees.',
      'If both sides returned something, this node is the LCA; otherwise pass up whichever side found a target.',
      'Binary lifting: precompute up[k][v], the 2^k-th ancestor of every node.',
      'Lift the deeper node until both have the same depth, then jump both up while their ancestors differ; the parent is the LCA.',
    ],
    example:
      'Tree 40 → (20, 60), 20 → (10, 30), 60 → (50, 70): LCA(10, 30) = 20, LCA(10, 50) = 40, LCA(20, 10) = 20.',
    whenToUse: [
      'Distance between two nodes: depth(a) + depth(b) − 2·depth(lca)',
      'Many ancestor queries on a fixed tree (binary lifting)',
      'Version control: finding the merge base of two branches',
    ],
    pitfalls: [
      'In a BST you can use key order, but the general version must not assume it',
      'Forgetting that a node can be its own ancestor',
      'Binary lifting needs the root to point to itself',
    ],
  },
  'list-cycle': {
    topicId: 'list-cycle',
    concept:
      "A linked list has a cycle when following next pointers eventually returns to a node already seen, so the walk never ends. Floyd's algorithm detects this with just two pointers and no extra memory, and can also find the node where the loop begins.",
    analogy:
      'A tortoise and a hare on a running track: if the track is a loop, the faster hare will eventually lap the tortoise.',
    steps: [
      'Start slow and fast at the head.',
      'Each step, move slow by 1 node and fast by 2 nodes.',
      'If fast reaches null, the list has an end – no cycle.',
      'If slow and fast meet, there is a cycle.',
      'Reset one pointer to the head and move both by 1; where they meet is the start of the loop.',
    ],
    example:
      '1 → 2 → 3 → 4 → 5 → back to 3: slow/fast meet at 4 or 5; then head and meeting point move together and meet at 3.',
    whenToUse: [
      'Detecting corrupted or circular linked structures',
      'Finding a repeated value in an array treated as a function (duplicate-number problem)',
      'Any "does this sequence repeat?" question with O(1) memory',
    ],
    pitfalls: [
      'Checking fast.next before moving twice to avoid a null crash',
      'A hash set of visited nodes also works but costs O(n) memory',
      'The meeting point is not the loop start – phase 2 is needed',
    ],
  },
  'merge-lists': {
    topicId: 'merge-lists',
    concept:
      'Merging two sorted linked lists produces one sorted list by repeatedly picking the smaller head. Instead of copying values, we re-link the existing nodes, so the merge uses no extra memory.',
    analogy:
      'Two queues of people sorted by height merging into one: at each moment the shorter of the two people at the front steps into the new line.',
    steps: [
      'Create a dummy node and a tail pointer that starts at it.',
      'Compare the heads of both lists.',
      "Link the smaller head after tail, move that list's head forward, and move tail.",
      'When one list runs out, link the rest of the other list in one step.',
      'Return dummy.next as the head of the merged list.',
    ],
    example:
      'a = 1 → 4 → 7, b = 2 → 3 → 8: take 1, 2, 3, 4, 7, then attach 8 → 1 → 2 → 3 → 4 → 7 → 8.',
    whenToUse: [
      'The merge step of merge sort on linked lists',
      'Combining sorted streams or logs',
      'Merging k sorted lists (with a heap)',
    ],
    pitfalls: [
      'Forgetting to attach the leftover list at the end',
      'Special-casing the first node instead of using a dummy',
      'Using < instead of ≤ breaks stability for equal values',
    ],
  },
  'lru-cache': {
    topicId: 'lru-cache',
    concept:
      'An LRU (least recently used) cache keeps a fixed number of items and, when full, throws away the one that was used longest ago. Combining a hash map with a doubly linked list makes both lookups and reordering O(1).',
    analogy:
      'A small desk with room for three books: the book you just used goes on top of the pile, and when a fourth arrives the one at the bottom goes back to the shelf.',
    steps: [
      'The hash map maps each key to its node in the linked list.',
      'The list is ordered from most recently used (front) to least recently used (back).',
      'get(key): look it up in the map; if present, move its node to the front and return the value.',
      'put(key, value): if present, update and move to the front; otherwise create a node at the front.',
      'If the cache is over capacity, remove the node at the back and delete its key from the map.',
    ],
    example:
      'capacity 2: put(1), put(2), get(1) → order 1, 2; put(3) evicts 2 (least recent) → order 3, 1.',
    whenToUse: [
      'Caching web pages, images or database rows',
      'Memoising expensive function calls with limited memory',
      'A classic system-design interview question',
    ],
    pitfalls: [
      'Forgetting to update the map when evicting',
      'Using a singly linked list makes unlinking O(n)',
      'Sentinel head/tail nodes avoid many null checks',
    ],
  },
  'bloom-filter': {
    topicId: 'bloom-filter',
    concept:
      'A Bloom filter is a tiny, probabilistic set. It never stores the items themselves; it sets a few bits chosen by k hash functions. It can say "definitely not in the set" or "probably in the set" – it may give false positives but never false negatives.',
    analogy:
      "A nightclub stamp system: every guest gets stamps on k fingers; if you lack any stamp you definitely never entered, but having all of them might be a coincidence from other guests' smudges.",
    steps: [
      'Start with m bits, all 0.',
      'To insert x, compute k hash positions and set those bits to 1.',
      'To check x, compute the same k positions.',
      'If any of them is 0, x was definitely never inserted.',
      'If all are 1, x is probably in the set – or the bits were set by other items (false positive).',
    ],
    example:
      'm = 10, k = 2: "cat" sets bits 3 and 7, "dog" sets 1 and 7. Checking "owl" hits bits 3 and 5 → bit 5 is 0 → definitely not.',
    whenToUse: [
      'Skipping expensive disk or network lookups for keys that do not exist',
      'Spell checkers, "already seen URL" checks in crawlers',
      'Databases like Cassandra and Bigtable before reading files',
    ],
    pitfalls: [
      'You cannot delete items (unless you use a counting Bloom filter)',
      'Too small m or too many items raises the false-positive rate quickly',
      'Too many hash functions fill the array faster – best k ≈ (m / n)·ln 2',
    ],
  },
};
