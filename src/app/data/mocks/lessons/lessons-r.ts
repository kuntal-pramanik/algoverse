import { LessonDto } from '../../models/lesson';

/** Lessons for: trees additions, games and decisions. */
export const LESSONS_R: Readonly<Record<string, LessonDto>> = {
  'interval-kd-tree': {
    topicId: 'interval-kd-tree',
    concept:
      'Two search trees for questions about ranges and space. An interval tree is a binary search tree of intervals ordered by their start, where every node also stores the largest end in its subtree – so a search for overlaps can skip subtrees that end too early. A k-d tree splits points by x, then by y, then by x again, so a nearest-neighbour search can skip whole halves of the plane.',
    analogy:
      'Interval tree: a diary sorted by start time with a note on each page "the latest meeting from here on ends at 18:00" – if you want 19:00, skip ahead. k-d tree: looking for the nearest café, you first check your own district and only cross the river if the river is closer than the best café so far.',
    steps: [
      'Interval tree: insert by start, like a BST, and update max = largest end on the way down.',
      'To find overlaps with [a, b]: search the left subtree only if its max ≥ a.',
      'A node overlaps when start ≤ b and a ≤ end; search the right subtree only if the node starts ≤ b.',
      'k-d tree: take the median by x as the root, split the rest left and right, then use y one level down, and so on.',
      'Nearest point: go first to the side of each split line where the target is, keep the best distance.',
      'On the way back, cross a line only if it is closer than the best distance found.',
    ],
    example:
      'Interval tree of 16-21, 8-9, 25-30, 5-8, 15-23, 17-19, 26-26, 0-3, 6-10 and 19-20 with query [22, 25]: the answer is [15, 23] and [25, 30], found after visiting 5 of the 10 nodes. k-d tree of 50,50 20,80 80,20 30,30 70,70 with target 75,60: the root 50,50 is 26.9 away, then 80,20 (40.3), then 70,70 (11.2). The root line x = 50 is 25 away > 11.2, so the whole left half is skipped: 3 of 5 distances measured.',
    whenToUse: [
      'Interval tree: calendars, booking clashes, genome ranges, "which tasks were running at time t"',
      'k-d tree: nearest shop or driver, closest colour, nearest-neighbour search in a few dimensions',
      'Range searches: all points in a rectangle',
    ],
    pitfalls: [
      'Forgetting to update max on insert and delete makes the pruning wrong',
      'Overlap with closed intervals is lo ≤ q.hi and q.lo ≤ hi – off-by-one with open ends',
      'A k-d tree built in insertion order can become unbalanced; build it from medians',
      'In many dimensions (dozens) a k-d tree ends up checking almost every point',
    ],
  },
  'persistent-segment-tree': {
    topicId: 'persistent-segment-tree',
    concept:
      'A persistent segment tree keeps every old version of an array available. An update never changes a node: it copies only the nodes on the path from the root to the changed leaf – about log n of them – and lets the copies point to the untouched halves of the old version. Each version has its own root, and old roots still describe the old array.',
    analogy:
      'Like editing a shared document by writing only the changed page on a new sheet and stapling it in front of the old ones: everyone holding an old table of contents still reads the old book.',
    steps: [
      'Build version 0 as a normal segment tree of sums.',
      'Update a[i] = x in version v: copy the root, go down into the half that contains i, copy that node too.',
      'At the leaf, make a new leaf holding x; the old leaf stays.',
      'Each copied node points to its new child and shares the other child with version v; its sum is the sum of both children.',
      'The copied root is the root of the new version.',
      'A query on any version starts at that version’s root and works exactly like in a normal segment tree.',
    ],
    example:
      'Version 0 = 3 1 4 1 5 9 2 6 has 15 nodes. a[2] = 7 creates version 1 with 4 new nodes (root, 0–3, 2–3 and leaf 2). Starting again from version 0, a[5] = 0 makes version 2 with 4 more nodes – 23 nodes instead of 45 for three full copies. The sum of 1–4 is 1 + 7 + 1 + 5 = 14 in version 1, while version 0 still gives 1 + 4 + 1 + 5 = 11.',
    whenToUse: [
      'Questions about the past: "what was the sum after the 5th update?"',
      'k-th smallest number in a range (one version per prefix of the array)',
      'Undo, branching histories, immutable data in functional languages',
    ],
    pitfalls: [
      'Changing a node in place instead of copying it silently breaks every older version',
      'Memory grows with every update: O(log n) new nodes each time',
      'Lazy range updates need extra care, because pushing a pending update down also has to copy',
    ],
  },
  'fib-pairing-heap': {
    topicId: 'fib-pairing-heap',
    concept:
      'Fibonacci and pairing heaps are priority queues that are lazy: insert and decrease-key do almost nothing at once, and the tidying is done later by delete-min. A Fibonacci heap keeps a list of trees and links trees of equal degree during delete-min; a cut node’s parent gets marked, and a parent that loses a second child is cut too. A pairing heap is one tree whose children are melded in pairs after the root is removed.',
    analogy:
      'Like a desk where new papers are just put on top of the pile and only sorted when you need the most urgent one – and the sorting work you do then is paid for by all the quick drops before.',
    steps: [
      'Insert: Fibonacci adds a one-node tree to the root list; pairing melds it with the root (the larger root becomes a child).',
      'Decrease-key: change the key; if it is now smaller than its parent, cut it off with its subtree.',
      'Fibonacci: the cut tree joins the root list; an unmarked parent gets marked, a marked parent is cut too (cascading cut).',
      'Pairing: the cut tree is melded with the root.',
      'Delete-min, Fibonacci: the children join the root list, then trees of equal degree are linked until all degrees differ.',
      'Delete-min, pairing: meld the children in pairs from left to right, then meld the results from right to left.',
    ],
    example:
      'Insert 23, 7, 21, 3, 18, 52, 38, 39, 41, 17, 30, 24, 26, 46 into a Fibonacci heap: 14 one-node trees. Delete-min removes 3 and needs 10 links (first 23 under 7, then 21 under 18, then 18 under 7, …), leaving 3 trees with min 7. Decrease 41 to 5: 5 < its parent 39, so it is cut to the root list, 39 is marked, and 5 is the new min.',
    whenToUse: [
      'Dijkstra and Prim with many decrease-key calls: O(E + V log V) with a Fibonacci heap',
      'Pairing heaps in practice: simple and fast, used in many libraries',
      'When melding two heaps must be cheap',
    ],
    pitfalls: [
      'The good bounds are amortised: a single delete-min can be slow',
      'Fibonacci heaps have large constants – a binary heap is often faster for small inputs',
      'Without cascading cuts, trees get too thin and the O(log n) bound is lost',
      'Decrease-key needs a handle to the node; you cannot find a key quickly in a heap',
    ],
  },
  'heavy-light': {
    topicId: 'heavy-light',
    concept:
      'Heavy-light decomposition answers questions about paths in a tree (sum, maximum, update) quickly. Each node marks the child with the biggest subtree as heavy; heavy edges form chains. Numbering the nodes so that every chain is one block of an array turns any path into a few array ranges, which a segment tree answers in O(log n) each.',
    analogy:
      'Like a city’s main roads and side streets: from anywhere you only take a few side streets before you reach a main road, and a main road can be driven in one go.',
    steps: [
      'Compute the size of every subtree, from the leaves up.',
      'For every node, the child with the largest subtree is heavy; the other children are light.',
      'Walk the tree visiting the heavy child first, numbering the nodes – every heavy chain gets consecutive numbers.',
      'For a path u–v: while u and v are on different chains, take the one whose chain head is deeper, use the block from its head to it, and jump to the head’s parent.',
      'When both are on one chain, take the block between them.',
      'Answer each block with a segment tree over the numbered array.',
    ],
    example:
      'In the tree with edges 1-2 1-3 2-4 2-5 3-6 3-7 4-8 5-9 5-10 6-11 9-12 9-13, the chains are 1-2-5-9-12, 3-6-11, 4-8 and single nodes. The path 13 → 7 becomes 4 blocks (#11, #12, #5 and #0–3) with sum 1 + 9 + 7 + 3 + 5 + 8 + 4 = 37 – the same as walking up node by node to the common ancestor 1.',
    whenToUse: [
      'Many queries and updates on tree paths: path sum, path maximum, add to a path',
      'Network or company trees where values on nodes or edges change',
      'Lowest common ancestor as a by-product',
    ],
    pitfalls: [
      'A light edge at least halves the subtree size – choosing the heavy child by depth instead of size breaks the bound',
      'Edge values must be stored at the lower node, and the top node of the last block left out',
      'Recursive DFS can overflow the stack on long, thin trees; use an explicit stack',
    ],
  },
  minimax: {
    topicId: 'minimax',
    concept:
      'Minimax finds the best move in a two-player game by imagining every continuation. At the end of a game the value is +1 (X wins), −1 (O wins) or 0 (draw). Going back up the game tree, X (MAX) picks the largest value and O (MIN) the smallest, because each assumes the other plays perfectly. Alpha-beta pruning gives the same answer but skips branches that cannot change it.',
    analogy:
      'Like a chess player thinking "if I go here, the best reply is that, and then my best answer is…" – and stopping to think about a move as soon as one reply already makes it worse than a move found earlier.',
    steps: [
      'If the game is over, return +1, −1 or 0.',
      'Otherwise try every possible move and value the position after it (recursively).',
      'X returns the largest value of its moves, O the smallest.',
      'Alpha-beta: α is what X is already sure of, β what O is already sure of.',
      'After each move X raises α and O lowers β; as soon as α ≥ β, skip the remaining moves.',
    ],
    example:
      'In the position X.O / .O. / ..X with X to move, O threatens 3-5-7, so X must play 7 – which also creates two threats of its own, and X wins (value +1). Plain minimax values 178 positions to prove it; alpha-beta with the same move order values only 83.',
    whenToUse: [
      'Two-player games with full information and no luck: tic-tac-toe, Connect Four, chess, checkers',
      'With a depth limit and an evaluation function for large games',
      'Worst-case decisions against an opponent',
    ],
    pitfalls: [
      'The tree grows as b^d – real games need a depth limit and a heuristic score',
      'Alpha-beta saves most when the best moves are tried first; with a bad order it saves little',
      'Values only from one player’s view: mixing up MAX and MIN gives the worst move',
      'It assumes a perfect opponent, which can make it miss traps a weaker opponent would fall into',
    ],
  },
  mcts: {
    topicId: 'mcts',
    concept:
      'Monte Carlo tree search picks a move by trial instead of by searching everything. It repeats four steps many times: select a promising path in the tree it has grown so far, expand it by one new move, simulate a random game from there, and back up the result along the path. The move that was visited most often is played.',
    analogy:
      'Like trying restaurants in a new town: you mostly return to the ones that were good, but now and then try one you have hardly visited, in case it is even better.',
    steps: [
      'Select: from the root, go to the child with the largest UCB1 = wins / visits + c · √(ln(parent visits) / visits) until a node has untried moves.',
      'Expand: add one untried move as a new node.',
      'Simulate: play random moves until the game ends.',
      'Back up: every node on the path gets one more visit and a win (½ for a draw) if its player won.',
      'After all iterations, play the most visited move.',
    ],
    example:
      'A move with 3 wins in 4 visits under a parent with 10 visits scores 0.75 + 1.41 · √(ln 10 / 4) = 1.82; a move tried once and lost scores 0 + 1.41 · √(ln 10 / 1) = 2.15 – so the rarely tried move is explored next. In X.O / .O. / ..X with 60 playouts (seed 7), square 7 is visited 27 times with 22.5 wins and is chosen – the same move minimax finds.',
    whenToUse: [
      'Games too large for minimax: Go (AlphaGo), general game playing',
      'When no good evaluation function is known – random playouts replace it',
      'Planning under uncertainty; the search can stop at any time with an answer',
    ],
    pitfalls: [
      'Too few iterations give a random-looking choice',
      'Random playouts can be misleading when a single precise move matters (traps)',
      'Count wins for the player who made the move, not always for the same player',
      'The exploration constant c needs tuning: too small never explores, too large never settles',
    ],
  },
};
