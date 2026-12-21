# AlgoVerse · DSA Visualizer

Interactive, animated visualizations of data structures and algorithms – built with Angular 22 signals and
Tailwind CSS v4. Everything runs in the browser; there is no backend.

## Features

271 topics in 21 categories:

- **Linear structures** – array, stack, queue / circular queue, deque, linked lists (singly, doubly,
  circular), cycle detection, merging sorted lists, reversing in k-groups
- **Searching** – linear, binary, lower & upper bound, jump, interpolation, exponential, ternary, Fibonacci,
  quickselect, binary search on the answer; a search race and a sandbox
- **Sorting** – bubble, selection, insertion, cocktail, shell, merge, quick, heap, counting, radix, comb,
  gnome, odd-even, cycle, pancake, bucket, 3-way and dual-pivot quick sort, introsort, Timsort, external merge sort; plus a **sorting race** and a **write-your-own-sort** sandbox
- **Algorithm analysis** – complexity lab: measure operation counts and watch Big-O appear on a chart
- **Array techniques** – two pointers, sliding window, prefix sums, Kadane, Dutch national flag,
  monotonic stack, merge intervals, trapping rain water
- **Strings** – naive matching, KMP, Rabin-Karp, Boyer-Moore, Z-algorithm, Manacher, Aho-Corasick,
  suffix array, string hashing, suffix automaton
- **Trees** – BST (with traversals), AVL, red-black, B-tree, binary heap, trie, segment tree, Fenwick tree,
  union-find, lowest common ancestor, skip list, treap, splay tree, B+ tree, lazy propagation, sparse
  table, building a tree from traversals, running median, top K, interval tree & k-d tree, persistent
  segment tree, Fibonacci & pairing heap, heavy-light decomposition; a search tree race and traversal practice
- **Hashing** – hash table (chaining, linear / quadratic probing, double hashing), LRU and LFU
  cache, Bloom filter, cuckoo hashing
- **Graphs** – BFS, DFS, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim, Kruskal, topological sort, connected
  and strongly connected components, cycle detection, bipartite check, bridges & articulation points,
  maximum flow, Tarjan's SCC, Euler path, 0-1 BFS, bipartite matching, grid pathfinding (A\*,
  bidirectional, jump point search, …), Karger min cut, Hungarian algorithm, minimum-cost flow,
  Johnson's algorithm; races, practice and a traversal sandbox
- **Greedy** – activity selection, fractional knapsack, Huffman coding, job sequencing, coin change
- **Dynamic programming** – Fibonacci and LCS (table or recursion + memo), 0/1 knapsack, edit distance, coin
  change, LIS, matrix chain, rod cutting, subset sum, minimum path sum, palindromic subsequence, word break,
  travelling salesman (bitmask), tree DP, digit DP, egg drop, burst balloons, convex hull trick; practice tables and a sandbox
- **Recursion & backtracking** – N-Queens, Tower of Hanoi, Sudoku, subsets & permutations, rat in a maze,
  graph colouring, knight's tour, combination sum, word search
- **Games & decisions** – minimax with alpha-beta pruning on tic-tac-toe, Monte Carlo tree search
- **Math & bits** – sieve, GCD & LCM, fast exponentiation, bit manipulation, base conversion,
  modular inverse, FFT
- **Computational geometry** – convex hull, closest pair of points, segment intersection, sweep
  line, Voronoi diagram
- **Machine learning basics** – k-means, gradient descent, perceptron and a small neural network
  (backpropagation), decision tree
- **Algorithms in real systems** – consistent hashing, rate limiting, LSM tree, Merkle tree, PageRank,
  LZ77 compression, reservoir sampling
- **Networks & cryptography** – TCP sliding window (go-back-N, selective repeat), TCP congestion
  control, CRC and Hamming code, Diffie-Hellman and RSA, SHA-256
- **Operating systems** – CPU scheduling: first come first served, shortest job first / shortest
  remaining time, round robin, priority with ageing, multilevel feedback queue, completely fair
  scheduler, a scheduling race; memory: page replacement, Belady's anomaly, virtual addresses,
  multi-level page tables, first/best/worst fit, buddy allocator, thrashing; threads: race condition,
  Peterson, semaphores, producer/consumer, readers/writers, dining philosophers, banker's algorithm,
  deadlock detection; storage: disk scheduling, file allocation, RAID, journaling
- **System design** – building blocks: load balancer, caching strategies, CDN, message queue,
  partitioned log with consumer groups, circuit breaker, back pressure, queues and utilisation; data
  at scale: sharding, replication, quorums, CAP theorem, transaction isolation (MVCC), write-ahead
  log, index or full scan, unique ids; agreement: Raft, two-phase commit, saga, gossip, vector
  clocks, CRDTs; counting and finding: HyperLogLog, count-min sketch, geohash and quadtree, inverted
  index; case studies: URL shortener, news feed, chat, ride hailing, video streaming and a design
  board that finds the bottleneck
- **Compiler design** – reading the text: tokenizer, regex to NFA, NFA to DFA, DFA minimisation,
  regex playground; structure: shunting yard, recursive descent, FIRST/FOLLOW, LL(1), Pratt, LR(0) /
  SLR / LALR, CYK, ambiguous grammars, syntax tree; meaning: symbol table, type checking, type
  inference; better code: three-address code, control-flow graph, constant folding, common
  subexpressions, liveness, SSA form, loop optimisations; running it: register allocation, instruction
  selection, stack machine, garbage collection, reference counting, and a tiny compiler with every stage

Every topic opens with a beginner lesson (concept, analogy, steps, worked example, pitfalls), accepts
your own input, and narrates each step with the _what_ and the _why_. Browse freely from the sidebar,
the searchable home explorer or `Ctrl+K`.

Learning tools and display options:

- **Playback** – play / pause / step / scrub / speed controls that stay in view, synced pseudocode
  (and Python, JavaScript, Java and C++ for some topics), live variables, colour legend, Big-O badges
- **Shareable links** – "Copy link" keeps your input, the operations you ran and the current step
- **Timeline marks & clickable pseudocode** – jump to swaps, recursive calls and results, or click a code
  line to go to the next time it runs
- **Your layout** – resize or hide the side column, fold its panels, zoom and pan large graphs and trees
- **Search** – `Ctrl+K` forgives typos, lists recently opened topics and runs actions ("toggle theme")
- **Accessibility** – high contrast, colour-blind safe colours, keyboard shortcuts
- **Predict mode** – pauses at key moments and asks what happens next
- **Call stack & recursion tree** – for recursive sorts, tree traversals, backtracking and memoized DP
- **Races** – two sorts, searches, path searches, graph algorithms or search trees side by side on the same input
- **Practice** – play the algorithm: click the next node, or fill in the next table cell
- **Sandboxes** – write your own sort, search, graph traversal or DP table in JavaScript and watch it run
- **Complexity lab** – measure Big-O instead of believing it
- **Problem patterns** – describe a problem in a sentence and get pointed to the technique and its topics
- **Favourites, notes and saved inputs** – kept in your browser only
- **Export** – a step as PNG or SVG, a whole run as an animated GIF
- **Presentation mode** – full screen with larger text, for teaching
- **Works offline** – installable as an app; fonts are included, nothing is loaded from other sites
- **Watch it fail** – inputs that break an algorithm or hit its worst case, for some topics
- **Draw your own graph**, and an optional **sound mode** for sorting

Keyboard: `Space` play / pause, `←`/`→` step, `Shift`+`←`/`→` timeline marks, `Home`/`End` jump, `F`
presentation mode, `Ctrl+K` search, `Ctrl+B` sidebar, `?` all shortcuts.

## Documentation

Open these in a browser; they work offline:

- [User guide](<docs/AlgoVerse - User Guide v1.0.html>) – getting around, every tool, input formats, glossary, FAQ
- [Application & developer guide](<docs/AlgoVerse - Application & Developer Guide v1.0.html>) – how it works,
  architecture, adding a topic, tests and CI
- [Roadmap & to-do](<docs/AlgoVerse - Roadmap & To-do v1.0.html>) – what is built and what is planned
- `CLAUDE.md` and `.claude/rules/` – the conventions in short form

## Development

```bash
npm install              # Node 24; also installs the git hooks (husky)
npm start                # http://localhost:4200
npm run check            # format check, lint, stylelint, typecheck, both test runners
npm run build            # production build (with the offline service worker)
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org) (`feat: …`, `fix(ui): …`);
the commit-msg hook and CI enforce it.

Most new topics need a single file: describe the inputs and the engine as a _scenario_
(`src/app/features/<feature>/scenarios/`), then add the catalog entry, lesson and route. The developer guide
shows a complete example.

The service worker only exists in production builds. To try it, build and start the server, then open
http://localhost:4000 (PowerShell: `$env:NG_ALLOWED_HOSTS='localhost'; npm run serve:ssr:dsa-visualizer`).
