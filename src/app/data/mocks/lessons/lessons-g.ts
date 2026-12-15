import { LessonDto } from '../../models/lesson';

/** Lessons for: trees, graphs, math, geometry, algorithms in real systems. */
export const LESSONS_G: Readonly<Record<string, LessonDto>> = {
  // ── Trees ─────────────────────────────────────────────────
  'skip-list': {
    topicId: 'skip-list',
    concept:
      'A skip list is a sorted linked list with express lanes. Some nodes also appear on higher levels, chosen by coin flips, and a search uses the high levels to jump over many nodes at once.',
    analogy: 'Trains: take the express for the long distance, then change to the local train.',
    steps: [
      'Start at the top-left.',
      'Jump right as long as the next key is not too large.',
      'Otherwise go down one level.',
      'On level 0 you have found the key or its place.',
      'A new key flips coins to decide on how many levels it appears.',
    ],
    example: 'Level 1: 3 → 19 → 50, level 0: 3 7 12 19 25 50. Search 25: 3 → 19, down, → 25.',
    whenToUse: [
      'Sorted maps that are easy to write (Redis uses them)',
      'Concurrent data structures',
    ],
    pitfalls: ['O(log n) is an average, not a guarantee', 'Needs extra pointers'],
  },
  treap: {
    topicId: 'treap',
    concept:
      'A treap is a search tree by key and a heap by random priority at the same time. The random priorities keep it balanced without special balancing rules.',
    analogy:
      'Seats sorted by name from left to right, but people with a higher lottery number sit further up.',
    steps: [
      'Insert the key as a leaf like in a normal search tree.',
      'Give it a random priority.',
      'While its parent has a lower priority, rotate it up.',
      'To delete, rotate the node down until it is a leaf, then remove it.',
    ],
    example:
      'Keys 10 (p 50), 20 (p 80): 20 is inserted below 10, but 80 > 50 → rotate 20 to the top.',
    whenToUse: ['A simple balanced tree', 'When trees must be split and merged'],
    pitfalls: ['Balance is only very likely, not guaranteed', 'Equal priorities need a tie-break'],
  },
  'splay-tree': {
    topicId: 'splay-tree',
    concept:
      'A splay tree moves every node you use to the root by rotations. Keys that are needed often stay near the top, without storing any extra information.',
    analogy: 'The papers you used last lie on top of the pile on your desk.',
    steps: [
      'Search the key as usual.',
      'Zig-zig (straight line): rotate the parent first, then the node.',
      'Zig-zag (bend): rotate the node twice.',
      'Zig: one last rotation below the root.',
      'The key is now the root.',
    ],
    example: 'A chain 3 → 2 → 1: searching 1 rotates 2, then 1 → 1 is the root.',
    whenToUse: ['When a few keys are used much more often', 'Caches and network routers'],
    pitfalls: [
      'A single operation can take O(n); only the average over many is O(log n)',
      'Even reading changes the tree – bad for many readers at once',
    ],
  },
  'b-plus-tree': {
    topicId: 'b-plus-tree',
    concept:
      'A B+ tree keeps all records in its leaves; inner nodes only contain signposts. The leaves are linked, so reading a range is just walking to the right. Most databases store their indexes like this.',
    analogy:
      'A dictionary: the letters on the page edges lead you to a page, then you simply turn pages.',
    steps: [
      'Follow the signposts down to a leaf.',
      'Insert the key there; a full leaf splits and copies its middle key up.',
      'Full inner nodes split too and move their middle key up.',
      'When deleting, half-empty nodes borrow from or merge with a neighbour.',
      'For a range, find the first leaf and follow the links.',
    ],
    example:
      'Range 12–50: go down to the leaf with 12, then read leaf after leaf until a key > 50.',
    whenToUse: ['Database and file-system indexes', 'Range queries on disk'],
    pitfalls: [
      'A signpost is not a record: a deleted key may still appear in an inner node',
      'Different books count the order of the tree differently',
    ],
  },
  'lazy-segment-tree': {
    topicId: 'lazy-segment-tree',
    concept:
      'A segment tree answers range sums quickly. With lazy propagation it can also change a whole range at once: the update waits at a big node and is passed down only when needed.',
    analogy:
      'A boss tells the team leaders "everybody gets 3 more days off"; they inform the members when somebody asks.',
    steps: [
      'A node completely inside the range: update its sum and leave a note.',
      'A node completely outside: do nothing.',
      'Partly inside: pass the waiting note to both children, then visit them.',
      'On the way back, recompute the sum from the children.',
    ],
    example:
      'Add 2 to positions 0–3 of 8: only the node for 0–3 changes, its sum grows by 2 · 4 = 8.',
    whenToUse: ['Many range updates mixed with range queries'],
    pitfalls: [
      'Forgetting to push the note down before visiting children',
      'Multiply the amount by the size of the node when updating a sum',
    ],
  },
  'sparse-table': {
    topicId: 'sparse-table',
    concept:
      'A sparse table stores the minimum of every block whose length is a power of two. Any range is covered by two such blocks, so its minimum is found in constant time.',
    analogy: 'Two overlapping rulers that together cover the whole length.',
    steps: [
      'Blocks of length 1 are the values themselves.',
      'A block of length 2, 4, 8 … is the minimum of its two halves.',
      'For a query take the largest power of two that fits.',
      'Combine the block at the left end with the one ending at the right end.',
    ],
    example: 'Range 1–6 (length 6): blocks of 4 from 1 and from 3 → min of both.',
    whenToUse: ['Many minimum / maximum / gcd queries on data that never changes'],
    pitfalls: [
      'Overlapping blocks are wrong for sums',
      'Any change of the array means building the table again',
    ],
  },
  'build-tree': {
    topicId: 'build-tree',
    concept:
      'A binary tree can be rebuilt from two visiting orders if one of them is the inorder. Preorder (or postorder) tells the root, inorder tells what belongs to its left and right.',
    analogy: 'Rebuilding a family tree from a list of elders and a seating plan.',
    steps: [
      'The first value of the preorder is the root.',
      'Find it in the inorder: left of it is the left subtree, right of it the right subtree.',
      'Repeat for the left part, then for the right part.',
      'With a postorder start from the end and build the right part first.',
    ],
    example: 'Preorder A B C, inorder B A C → A is the root, B left, C right.',
    whenToUse: ['Storing and restoring trees', 'Practising recursion on ranges'],
    pitfalls: [
      'Duplicate values make the result ambiguous',
      'Preorder and postorder alone are not enough',
    ],
  },

  // ── Graphs ────────────────────────────────────────────────
  'tarjan-scc': {
    topicId: 'tarjan-scc',
    concept:
      "Tarjan's algorithm finds groups of vertices that can all reach each other, using only one depth-first search. Every vertex remembers how far back it can get (its low-link).",
    analogy:
      'Exploring one-way streets with a ball of thread: if you can get back to where you started, everything on the way belongs together.',
    steps: [
      'Number the vertices in the order you discover them and push them onto a stack.',
      'low = smallest number reachable through the subtree and one arrow back.',
      'When low equals the own number, the vertex is the head of a group.',
      'Pop the stack down to it: that is the group.',
    ],
    example: 'A→B→C→A, C→D: D is alone; C and B get low 1, so A is the head of {A, B, C}.',
    whenToUse: ['Finding circular dependencies', '2-SAT', 'When reversing the graph is expensive'],
    pitfalls: [
      'Only vertices still on the stack may lower the low value',
      'Deep graphs can overflow the recursion stack',
    ],
  },
  'euler-path': {
    topicId: 'euler-path',
    concept:
      "An Euler path uses every edge exactly once. It exists when the graph is connected and no vertex, or exactly two, have an odd number of edges. Hierholzer's algorithm finds it in linear time.",
    analogy: 'Drawing a house without lifting the pen.',
    steps: [
      'Count the edges at every vertex and check the odd ones.',
      'Start at an odd vertex (or anywhere if there is none).',
      'Walk along unused edges until you are stuck.',
      'Step back and write vertices down; take open detours on the way.',
      'The list read backwards is the path.',
    ],
    example:
      'House with 5 corners and 8 lines: the two bottom corners are odd → start at one, end at the other.',
    whenToUse: ['Postman, snow plough and inspection routes', 'Putting DNA pieces together'],
    pitfalls: [
      'Do not confuse it with a Hamilton path, which visits every VERTEX once',
      'In directed graphs compare incoming and outgoing edges',
    ],
  },
  'zero-one-bfs': {
    topicId: 'zero-one-bfs',
    concept:
      'When every edge costs 0 or 1, shortest paths do not need a priority queue. Free edges put the vertex at the front of a double-ended queue, edges of cost 1 at the back – the queue stays sorted by itself.',
    analogy:
      'At the counter, people who only return a form go to the front of the line, all others to the end.',
    steps: [
      'Start with distance 0 for the start vertex.',
      'Take the vertex at the front; its distance is final.',
      'Edge of cost 0: put the neighbour at the front.',
      'Edge of cost 1: put it at the back.',
      'Skip vertices that are already finished.',
    ],
    example: 'A–C free, C–F costs 1, F–H free → distance of H is 1.',
    whenToUse: ['Grids where breaking a wall costs 1', 'Fewest changes, turns or tolls'],
    pitfalls: ['Wrong as soon as another weight appears', 'A vertex can be in the deque twice'],
  },
  'bipartite-matching': {
    topicId: 'bipartite-matching',
    concept:
      'Pair up two groups, such as people and jobs, so that as many pairs as possible are formed. If the wanted partner is taken, the algorithm asks the other person to switch, and so on.',
    analogy: 'Moving people between seats so that one more person can sit down.',
    steps: [
      'Take an unmatched person and look at the jobs they can do.',
      'Free job: pair them.',
      'Taken job: try to find another job for its owner first.',
      'If the chain succeeds, the number of pairs grows by one.',
      'Repeat for every person.',
    ],
    example: 'A: P or Q, B: only P. A takes P; B wants P, so A switches to Q → 2 pairs.',
    whenToUse: ['Assigning tasks, rooms or tutors', 'Minimum vertex cover in two-sided graphs'],
    pitfalls: [
      'Simply taking the first free partner (greedy) can miss pairs',
      'It only works for graphs with two sides',
    ],
  },

  // ── Math ──────────────────────────────────────────────────
  'mod-inverse': {
    topicId: 'mod-inverse',
    concept:
      'The inverse of a modulo m is the number x with a · x leaving remainder 1. It replaces division in modular arithmetic. The extended Euclidean algorithm finds it, or shows that it does not exist.',
    analogy:
      'On a 12-hour clock: which number of 5-hour steps brings you to 1 o’clock? Five, since 5 · 5 = 25 = 1 mod 12.',
    steps: [
      'Run the Euclidean algorithm on m and a.',
      'For each remainder also keep the factor s with remainder ≡ a · s.',
      'If the last remainder is 1, its factor is the inverse.',
      'If it is larger than 1, there is no inverse.',
    ],
    example: '3 · 5 = 15 ≡ 1 (mod 7) → the inverse of 3 modulo 7 is 5.',
    whenToUse: ['RSA and other cryptography', 'Binomial coefficients modulo a prime'],
    pitfalls: ['It exists only when gcd(a, m) = 1', 'The factor can be negative: add m at the end'],
  },
  fft: {
    topicId: 'fft',
    concept:
      'The Fast Fourier Transform splits a signal into waves: how much of a slow, a medium, a fast wave does it contain? It reuses partial results so that n² steps become n log n.',
    analogy: 'A prism splits white light into its colours; the FFT does that with sound.',
    steps: [
      'Reorder the samples (even and odd positions, again and again).',
      'Combine neighbouring pairs with a "butterfly": u + w·v and u − w·v.',
      'Double the block size and repeat, log₂ n times.',
      'The size of each result says how strong that wave is.',
    ],
    example: '[1, 1, 1, 1] → [4, 0, 0, 0]: a constant signal contains no waves.',
    whenToUse: ['Audio, images and compression', 'Multiplying huge numbers or polynomials'],
    pitfalls: [
      'This version needs a power of two as length',
      'Rounding errors of floating-point numbers',
    ],
  },

  // ── Geometry ──────────────────────────────────────────────
  'line-intersection': {
    topicId: 'line-intersection',
    concept:
      'Do two segments cross? Four left-or-right questions are enough: the ends of each segment must lie on different sides of the other one. No division and no slopes are needed.',
    analogy:
      'A fence separates two people if one stands left and one right of it – and the fence is long enough.',
    steps: [
      'Compute the turn direction with a cross product.',
      'Check on which side of AB the points C and D lie.',
      'Check on which side of CD the points A and B lie.',
      'Different sides both times: they cross.',
      'A value of 0 means "on the line": check whether the point is within the segment.',
    ],
    example: 'A(0,0) B(4,4), C(0,4) D(4,0): turns +16, −16, −16, +16 → they cross at (2, 2).',
    whenToUse: ['Games, maps and drawing programs', 'Building block for many geometry algorithms'],
    pitfalls: [
      'Forgetting the touching and collinear cases',
      'Rounding errors when using slopes instead of cross products',
    ],
  },
  'sweep-line': {
    topicId: 'sweep-line',
    concept:
      'To find out whether any two of many segments intersect, slide a vertical line over the plane. Only segments that are neighbours on this line can meet next, so only neighbours are tested.',
    analogy: 'A scanner that looks at one thin strip of the page at a time.',
    steps: [
      'Sort all end points by x.',
      'Left end: insert the segment by height and test it with both neighbours.',
      'Right end: remove it and test the two that become neighbours.',
      'Stop at the first hit.',
    ],
    example: '1000 segments: about 2000 tests instead of 499,500 pairs.',
    whenToUse: [
      'Collision checks in maps and chip layouts',
      'Rectangle areas, closest pairs, schedules',
    ],
    pitfalls: [
      'Vertical segments and equal x values need extra care',
      'The order by height is only valid until the first intersection',
    ],
  },
  voronoi: {
    topicId: 'voronoi',
    concept:
      'A Voronoi diagram divides the plane among some sites: every place belongs to the nearest one. The borders are parts of the lines half-way between two sites.',
    analogy: 'Pizza delivery zones: you order from the closest shop.',
    steps: [
      'Start with the whole area for a site.',
      'For each other site, draw the line half-way between the two.',
      'Cut away the side that is closer to the other site.',
      'What is left is the cell of the site.',
      'Repeat for every site.',
    ],
    example: 'Two sites at x = 20 and x = 60 → the border is the vertical line x = 40.',
    whenToUse: ['Nearest shop, hospital or antenna', 'Natural-looking patterns in games'],
    pitfalls: [
      'Cutting all pairs is slow for many sites',
      'Cells at the edge are infinite unless you clip them to a box',
    ],
  },

  // ── Systems ───────────────────────────────────────────────
  'consistent-hashing': {
    topicId: 'consistent-hashing',
    concept:
      'Consistent hashing spreads data over servers so that adding or removing a server moves only a few keys. Servers and keys get a place on a ring, and each key belongs to the next server clockwise.',
    analogy:
      'A round table: every dish belongs to the next person clockwise. A new guest only takes over from one neighbour.',
    steps: [
      'Hash every server to one or more positions on the ring.',
      'Hash the key to a position too.',
      'Walk clockwise to the first server: it stores the key.',
      'New server: only keys just before it move.',
      'Server gone: its keys move to the next one.',
    ],
    example: '3 → 4 servers: with hash mod n about 3/4 of the keys move, on the ring about 1/4.',
    whenToUse: [
      'Distributed caches and databases (Cassandra, DynamoDB)',
      'Load balancers with sticky clients',
    ],
    pitfalls: [
      'One position per server spreads keys unevenly – use virtual nodes',
      'Very popular keys still overload one server',
    ],
  },
  'rate-limiter': {
    topicId: 'rate-limiter',
    concept:
      'A rate limiter protects a service by allowing only a certain number of requests per time. Token bucket, fixed window and sliding window are the three usual strategies, with different behaviour for bursts.',
    analogy: 'A turnstile that needs a token; a machine hands out new tokens at a steady pace.',
    steps: [
      'Token bucket: refill tokens over time, each request takes one.',
      'Fixed window: count requests per minute, reset at every full minute.',
      'Sliding window: count the requests of the last 60 seconds exactly.',
      'No token or limit reached: reject the request (HTTP 429).',
    ],
    example: 'Limit 3 per 10 s, requests at 8, 9, 9, 10, 11, 11: the fixed window lets all 6 pass.',
    whenToUse: ['Public APIs and login forms', 'Fair sharing between customers'],
    pitfalls: [
      'Fixed windows allow twice the limit around a border',
      'With several servers the counters must be shared',
    ],
  },
  'lsm-tree': {
    topicId: 'lsm-tree',
    concept:
      'An LSM tree makes writing very fast: new data goes into a small sorted table in memory. When it is full, it is written to disk as one sorted file. Files are never changed, only merged later.',
    analogy:
      'Notes go on a pad; a full page is filed in the folder; now and then you copy several pages into a clean one.',
    steps: [
      'Write into the table in memory (memtable).',
      'Full: flush it to disk as a sorted file.',
      'Reading: look in memory, then in the files from new to old.',
      'Deleting: write a marker that hides older values.',
      'Merge files from time to time and drop outdated values.',
    ],
    example: 'File 1: c=3, file 2: c=9 (newer) → get c returns 9; after merging only c=9 is left.',
    whenToUse: ['Databases with many writes (RocksDB, Cassandra, LevelDB)'],
    pitfalls: [
      'Reads may have to look into many files – Bloom filters help',
      'Merging needs disk bandwidth in the background',
    ],
  },
  'merkle-tree': {
    topicId: 'merkle-tree',
    concept:
      'A Merkle tree hashes data blocks, then hashes pairs of hashes until one root is left. The root is a fingerprint of everything, and a few hashes are enough to prove or find a single block.',
    analogy:
      'Seals on boxes inside boxes: if the outer seal is intact, nothing inside was touched.',
    steps: [
      'Hash every block: these are the leaves.',
      'Hash two neighbours together to get their parent.',
      'Repeat until only the root is left.',
      'Proof: send the sibling hashes on the way to the root.',
      'Comparing two copies: go down only where hashes differ.',
    ],
    example: '8 blocks: a proof needs only 3 hashes; a million blocks need only 20.',
    whenToUse: ['Git, Bitcoin, BitTorrent', 'Synchronising database copies'],
    pitfalls: [
      'The trusted root must come from a safe source',
      'Use a cryptographic hash function – the short one shown here is only for teaching',
    ],
  },
  pagerank: {
    topicId: 'pagerank',
    concept:
      'PageRank measures how important a web page is: a page counts more if important pages link to it. The ranks are computed by passing them along the links again and again until they settle.',
    analogy: 'A recommendation from a well-known expert counts more than one from a stranger.',
    steps: [
      'Give every page the same rank.',
      'Each page splits its rank evenly among the pages it links to.',
      'Every page also gets a small fixed share (random jumps).',
      'Repeat until the ranks hardly change.',
    ],
    example:
      'A and B link to C, C links to A: C collects from both, A gets all of C, B only the fixed share.',
    whenToUse: ['Ranking pages, papers or people in networks', 'Example of power iteration'],
    pitfalls: [
      'Pages without outgoing links lose rank unless it is shared out',
      'Without random jumps, closed groups of pages swallow all rank',
    ],
  },
  lz77: {
    topicId: 'lz77',
    concept:
      'LZ77 compresses text by pointing back: "go back 7 characters and copy 4". Repeated parts are stored only once, and nothing is lost. ZIP, gzip and PNG use this idea.',
    analogy: 'Writing "same as above" in a list instead of copying the line again.',
    steps: [
      'Look at the text that is still to be encoded.',
      'Search the last characters (the window) for the longest match.',
      'Write how far back it is, how long it is, and the next character.',
      'Move forward and repeat.',
      'To decode, follow the instructions and copy.',
    ],
    example: '"abababc" → (0,0,a) (0,0,b) (2,4,c).',
    whenToUse: ['Texts, logs and web pages with many repetitions'],
    pitfalls: [
      'Random or already compressed data does not get smaller',
      'A small window misses repetitions that are far away',
    ],
  },
};
