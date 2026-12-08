# AlgoVerse · DSA Visualizer

Interactive, animated visualizations of data structures and algorithms – built with Angular 22 signals and
Tailwind CSS v4. Everything runs in the browser; there is no backend.

## Features

- **Sorting** – bubble, selection, insertion, cocktail, shell, merge, quick, heap, counting, radix
- **Searching** – linear, binary, jump, interpolation, exponential, ternary
- **Linear structures** – array, stack, queue / circular queue, deque, singly / doubly / circular linked list
- **Trees** – BST (with traversals), AVL, red-black, binary heap, trie, segment tree, union-find
- **Hashing** – separate chaining, linear & quadratic probing, load factor and rehashing
- **Graphs** – BFS, DFS, Dijkstra, Bellman-Ford, Prim, Kruskal, topological sort, grid pathfinding (A*, …)
- **Greedy** – activity selection, fractional knapsack, Huffman coding, job sequencing, coin change (vs DP)
- **Dynamic programming** – Fibonacci, LCS, 0/1 knapsack, edit distance, coin change, LIS
- **Backtracking** – N-Queens, Tower of Hanoi, Sudoku, subsets & permutations

Every topic opens with a beginner lesson (concept, analogy, steps, worked example, pitfalls), accepts
your own input, and narrates each step with the _what_ and the _why_. Browse freely from the sidebar,
the searchable home explorer or `Ctrl+K`. Every visualizer has
play / pause / step / scrub / speed controls, synced pseudocode highlighting, live
variables & calculations, a colour legend and Big-O badges. Keyboard: `Space`, `←`/`→`, `Home`/`End`,
`Ctrl+K` to search.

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
