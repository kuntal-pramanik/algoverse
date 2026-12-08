import { LessonDto } from '../../models/lesson';

/** Lessons for new topics in: dp, backtracking. */
export const LESSONS_E: Readonly<Record<string, LessonDto>> = {
  // ── Dynamic programming ─────────────────────────────────────
  'matrix-chain': {
    topicId: 'matrix-chain',
    concept:
      'Multiplying a chain of matrices gives the same result in any grouping, but the amount of work changes hugely. Matrix chain DP finds the grouping (parentheses) with the fewest scalar multiplications by solving every shorter chain first.',
    analogy:
      'Like planning a road trip with several stops: the order you combine the legs decides how much fuel you burn, not where you end up.',
    steps: [
      'Multiplying a p×q matrix by a q×r matrix costs p·q·r multiplications.',
      'dp[i][j] = cheapest cost for the chain Aᵢ…Aⱼ; a single matrix costs 0.',
      'For longer chains, try every split point k: left part + right part + the cost of joining them.',
      'Fill the table by chain length (2, 3, …) so the parts are always ready.',
      'Remember the best split for each cell and follow it to print the parentheses.',
    ],
    example:
      'A(10×30), B(30×5), C(5×60): (AB)C = 1500 + 3000 = 4500, but A(BC) = 9000 + 18000 = 27000.',
    whenToUse: [
      'Ordering any associative chain of costly operations',
      'Learning "interval DP" (split a range at k)',
    ],
    pitfalls: [
      'Filling row by row instead of by chain length uses cells that are not ready yet',
      'Off-by-one between matrix index i and dimension p[i − 1]',
    ],
  },
  'rod-cutting': {
    topicId: 'rod-cutting',
    concept:
      'You have a rod of length n and a price for every piece length. Rod cutting finds how to cut the rod so the pieces sell for the most money. best[len] reuses the answers for shorter rods.',
    analogy:
      'Like a baker cutting a long loaf: is it better to sell it whole or as several smaller loaves at their prices?',
    steps: [
      'best[0] = 0 – an empty rod earns nothing.',
      'For each length len, try every first piece size from 1 to len.',
      'Candidate = price of the first piece + best[len − first piece].',
      'Keep the largest candidate and remember which first piece gave it.',
      'Follow the remembered cuts from n to list the pieces.',
    ],
    example:
      'Prices 1, 5, 8, 9 for lengths 1–4: a rod of 4 earns 9 whole, but 2 + 2 earns 5 + 5 = 10.',
    whenToUse: ['Cutting raw material into priced sizes', 'Any "unbounded knapsack" style problem'],
    pitfalls: [
      'Forgetting that selling the whole rod is also an option',
      'Recursion without memoisation repeats the same sub-lengths exponentially',
    ],
  },
  'subset-sum': {
    topicId: 'subset-sum',
    concept:
      'Subset sum asks whether some of the numbers add up exactly to a target. A yes/no table records, for each prefix of the numbers, which sums are reachable. The equal-partition puzzle is the same question with target = total ÷ 2.',
    analogy:
      'Like paying an exact amount with the coins in your pocket, each coin used at most once.',
    steps: [
      'dp[0][0] = true: taking nothing makes sum 0.',
      'For each number x and each sum s: you can skip x (copy dp[i − 1][s]).',
      'Or use x if it fits: dp[i − 1][s − x] must be true.',
      'The answer is dp[n][target].',
      'Walk back: if the cell above is false, x must have been used.',
    ],
    example:
      '{3, 4, 5, 2}, target 9: 4 + 5 = 9 → yes. Partition {1, 5, 11, 5}: total 22, half 11 = 11 or 1 + 5 + 5.',
    whenToUse: ['Exact budget / load balancing questions', 'Splitting items into two equal groups'],
    pitfalls: [
      'An odd total can never be split into equal halves',
      'The table grows with the target value, so huge targets are slow (pseudo-polynomial)',
    ],
  },
  'min-path-sum': {
    topicId: 'min-path-sum',
    concept:
      'Each grid cell has a cost and you may only move right or down. The cheapest way to reach a cell must come from the cheaper of its top or left neighbour, so the whole grid fills in one pass.',
    analogy:
      'Like crossing a city on a one-way grid: to reach any corner cheaply you must have arrived from the cheaper of the two streets leading in.',
    steps: [
      'dp[0][0] = cost of the start cell.',
      'The first row and column have only one way in, so they are running sums.',
      'Every other cell: dp[r][c] = cost[r][c] + min(dp above, dp left).',
      'The answer is in the bottom-right cell.',
      'Walk back choosing the cheaper neighbour to draw the path.',
    ],
    example: 'Grid 1 3 1 / 1 5 1 / 4 2 1 → cheapest path 1 → 3 → 1 → 1 → 1 = 7.',
    whenToUse: ['Grid routing with only forward moves', 'Introducing 2-D DP tables'],
    pitfalls: [
      'Allowing up/left moves breaks the DP – then you need Dijkstra',
      'Forgetting to add the start cell cost',
    ],
  },
  lps: {
    topicId: 'lps',
    concept:
      'The longest palindromic subsequence is the longest set of letters (in order, gaps allowed) that reads the same forwards and backwards. dp[i][j] solves it for the slice s[i..j], building up from short slices.',
    analogy:
      'Like folding a strip of letters in half: matching letters at the two ends stack up, mismatched ends get trimmed off.',
    steps: [
      'Every single letter is a palindrome of length 1.',
      'For a slice s[i..j]: if the end letters match, wrap them around the best inside → +2.',
      'If they differ, drop one end and keep the better of the two shorter slices.',
      'Fill slices by length so shorter answers are always ready.',
      'dp[0][n − 1] is the answer; walk back to rebuild the palindrome.',
    ],
    example: '"BBABCBCAB" → "BABCBAB" (length 7).',
    whenToUse: [
      'Fewest deletions to make a palindrome (n − LPS)',
      'Practising interval DP on strings',
    ],
    pitfalls: [
      'Confusing subsequence (gaps allowed) with substring (contiguous)',
      'Filling the table row by row instead of by length',
    ],
  },
  'word-break': {
    topicId: 'word-break',
    concept:
      'Word break asks whether a string without spaces can be split into dictionary words. ok[i] records whether the first i letters can be split; a new position is reachable if some earlier reachable position is followed by a dictionary word.',
    analogy:
      'Like reading "thequickbrownfox" and mentally placing the spaces – each word you recognise lets you jump ahead.',
    steps: [
      'ok[0] = true – the empty prefix needs no words.',
      'For each end position i, look back at every j with ok[j] = true.',
      'If s[j..i) is a dictionary word, mark ok[i] = true and remember that word.',
      'The text splits if ok[n] is true.',
      'Follow the remembered words backwards to print the split.',
    ],
    example: '"applepenapple" with {apple, pen} → apple · pen · apple.',
    whenToUse: [
      'Tokenising text without spaces (hashtags, URLs)',
      'Checking if input can be built from a vocabulary',
    ],
    pitfalls: [
      'Greedy longest-match can fail ("cats and dog" vs "cat sand dog")',
      'Plain recursion re-checks the same suffix exponentially often',
    ],
  },

  // ── Backtracking ────────────────────────────────────────────
  'rat-maze': {
    topicId: 'rat-maze',
    concept:
      'The rat starts in the top-left corner and must reach the bottom-right through open cells. It tries a move, keeps going while it can, and when it hits a dead end it steps back and tries the next direction – that undo-and-retry is backtracking.',
    analogy:
      'Like exploring a hedge maze with chalk: mark your path, and when you hit a dead end walk back to the last junction and try another way.',
    steps: [
      'Stand on a cell and add it to the path.',
      'If it is the exit, you are done.',
      'Try each direction in a fixed order (down, right, up, left).',
      'Skip walls, cells outside the maze and cells already on the path.',
      'If no direction works, remove the cell from the path and return to the previous one.',
    ],
    example:
      'From (1,1) down is a wall, right leads on to (1,2) … if (1,2) is a dead end, come back to (1,1) and try up.',
    whenToUse: [
      'Finding any path through a small maze or puzzle',
      'Learning how recursion keeps track of where to resume',
    ],
    pitfalls: [
      'Forgetting to mark the current path causes endless loops',
      'DFS finds a path, not necessarily the shortest – use BFS for that',
    ],
  },
  'graph-coloring': {
    topicId: 'graph-coloring',
    concept:
      'Graph colouring gives each vertex a colour so that no edge connects two vertices of the same colour, using at most m colours. Backtracking colours vertices one by one and undoes a choice as soon as later vertices get stuck.',
    analogy: 'Like colouring a map so that neighbouring countries never share a colour.',
    steps: [
      'Take the next uncoloured vertex.',
      'Try colour 1, 2, … m in turn.',
      'Reject a colour if any neighbour already has it.',
      'Accept the first safe colour and move to the next vertex.',
      'If no colour is safe, go back and change the previous vertex.',
    ],
    example: 'Triangle A-B-C needs 3 colours: A=1, B=2, then C cannot be 1 or 2, so C=3.',
    whenToUse: [
      'Scheduling exams or meetings without clashes',
      'Register allocation and map colouring',
    ],
    pitfalls: [
      'Finding the minimum number of colours is NP-hard – this search can be exponential',
      'A graph with a self-loop can never be coloured',
    ],
  },
  'knights-tour': {
    topicId: 'knights-tour',
    concept:
      "A knight's tour visits every square of the board exactly once using knight jumps. Plain backtracking tries jumps in a fixed order and undoes them when stuck; Warnsdorff's rule instead jumps to the square with the fewest onward moves first, which almost never gets stuck.",
    analogy:
      'Like visiting every room of a house: go to the hard-to-reach rooms first, before you cut yourself off from them.',
    steps: [
      'Place the knight on the start square and number it 1.',
      'List the unvisited squares one knight jump away.',
      '(Warnsdorff) Sort them by how many onward moves each would have.',
      'Jump to the first candidate and continue numbering.',
      'If no jump is possible before all squares are numbered, undo the last move and try the next candidate.',
    ],
    example:
      'On a 5×5 board starting at the corner, Warnsdorff finds a full 25-move tour with little or no backtracking.',
    whenToUse: [
      'Showing how a good heuristic tames exponential search',
      'Hamiltonian-path style puzzles on grids',
    ],
    pitfalls: [
      'Plain backtracking on 8×8 can take astronomically long',
      'Boards smaller than 5×5 have no tour from the corner',
    ],
  },
  'combination-sum': {
    topicId: 'combination-sum',
    concept:
      'Combination sum lists every way to reach a target by adding candidates, where each candidate may be used many times. Each recursive call tracks the amount still remaining; reaching 0 records a result, overshooting is pruned.',
    analogy:
      'Like listing every way to pay 8 using 2, 3 and 5 coins, without counting 2+3 and 3+2 as different.',
    steps: [
      'Sort the candidates.',
      'At each step choose a candidate that is at least the last one chosen (avoids duplicates).',
      'Subtract it from the remaining amount and recurse.',
      'Remaining 0 → record the combination; then undo and try the next candidate.',
      'If a candidate is larger than the remaining amount, stop – all later ones are larger too (pruning).',
    ],
    example: 'Candidates {2, 3, 5}, target 8 → 2+2+2+2, 2+3+3, 3+5.',
    whenToUse: [
      'Enumerating change-making or recipe combinations',
      'Learning pruning in recursion trees',
    ],
    pitfalls: [
      'Restarting from index 0 each time produces duplicate orderings',
      'A candidate of 1 (or a big target) makes the tree explode',
    ],
  },
  'word-search': {
    topicId: 'word-search',
    concept:
      'Word search looks for a word in a letter grid by walking between neighbouring cells (up, down, left, right), using each cell at most once. From every matching start cell it follows matching letters deeper and backtracks when the next letter is not next door.',
    analogy:
      'Like a word-hunt puzzle where your finger traces letters – lift it back one step whenever the trail stops matching.',
    steps: [
      "Scan the grid for cells equal to the word's first letter.",
      'From there, mark the cell used and look at its four neighbours for the next letter.',
      'Follow any matching neighbour and repeat for the following letter.',
      'If the last letter matches, the word is found.',
      'If no neighbour continues, unmark the cell and backtrack.',
    ],
    example:
      'Grid ABCE / SFCS / ADEE: "ABCCED" goes A → B → C → C → E → D; "ABCB" would need to reuse B, so it fails.',
    whenToUse: [
      'Boggle-style games and grid puzzles',
      'Practising DFS with a visited set on a grid',
    ],
    pitfalls: [
      'Forgetting to unmark cells on backtrack hides valid paths',
      'Allowing the same cell twice gives wrong "found" answers',
    ],
  },
};
