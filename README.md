# AlgoVerse · DSA Visualizer

Interactive, animated visualizations of data structures and algorithms – built with Angular 22 signals and
Tailwind CSS v4. Everything runs in the browser; there is no backend.

## Features

107 topics in 14 categories:

- **Linear structures** – array, stack, queue / circular queue, deque, linked lists (singly, doubly,
  circular), cycle detection, merging sorted lists
- **Searching** – linear, binary, lower & upper bound, jump, interpolation, exponential, ternary, Fibonacci
- **Sorting** – bubble, selection, insertion, cocktail, shell, merge, quick, heap, counting, radix, comb,
  gnome, odd-even, cycle, pancake, bucket; plus a **sorting race** and a **write-your-own-sort** sandbox
- **Algorithm analysis** – complexity lab: measure operation counts and watch Big-O appear on a chart
- **Array techniques** – two pointers, sliding window, prefix sums, Kadane, Dutch national flag,
  monotonic stack
- **Strings** – naive matching, KMP, Rabin-Karp, Boyer-Moore, Z-algorithm, Manacher
- **Trees** – BST (with traversals), AVL, red-black, B-tree, binary heap, trie, segment tree, Fenwick tree,
  union-find, lowest common ancestor
- **Hashing** – hash table (chaining, linear / quadratic probing, double hashing), LRU cache, Bloom filter
- **Graphs** – BFS, DFS, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim, Kruskal, topological sort, connected
  and strongly connected components, cycle detection, bipartite check, bridges & articulation points,
  maximum flow, grid pathfinding (A\*, …)
- **Greedy** – activity selection, fractional knapsack, Huffman coding, job sequencing, coin change
- **Dynamic programming** – Fibonacci and LCS (table or recursion + memo), 0/1 knapsack, edit distance, coin
  change, LIS, matrix chain, rod cutting, subset sum, minimum path sum, palindromic subsequence, word break
- **Recursion & backtracking** – N-Queens, Tower of Hanoi, Sudoku, subsets & permutations, rat in a maze,
  graph colouring, knight's tour, combination sum, word search
- **Math & bits** – sieve, GCD & LCM, fast exponentiation, bit manipulation, base conversion
- **Computational geometry** – convex hull, closest pair of points

Every topic opens with a beginner lesson (concept, analogy, steps, worked example, pitfalls), accepts
your own input, and narrates each step with the _what_ and the _why_. Browse freely from the sidebar,
the searchable home explorer or `Ctrl+K`.

Learning tools on the visualizer pages:

- **Playback** – play / pause / step / scrub / speed controls that stay in view, synced pseudocode
  (and Python, JavaScript, Java and C++ for some topics), live variables, colour legend, Big-O badges
- **Shareable links** – "Copy link" keeps your input, the operations you ran and the current step
- **Predict mode** – pauses at key moments and asks what happens next
- **Call stack & recursion tree** – for recursive sorts, tree traversals, backtracking and memoized DP
- **Watch it fail** – inputs that break an algorithm or hit its worst case, for some topics
- **Draw your own graph**, and an optional **sound mode** for sorting

Keyboard: `Space` play / pause, `←`/`→` step, `Home`/`End` jump, `Ctrl+K` search, `Ctrl+B` sidebar.

## Development

```bash
npm install              # also installs the git hooks (husky)
npm start                # http://localhost:4200
npm run check            # format check, lint, stylelint, typecheck, both test runners
npm run build            # production build
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org) (`feat: …`, `fix(ui): …`);
the commit-msg hook and CI enforce it.

Project structure and conventions: see `CLAUDE.md` and `.claude/rules/`.
