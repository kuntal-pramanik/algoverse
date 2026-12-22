import { LessonDto } from '../../models/lesson';

/** Lessons for: graph additions. */
export const LESSONS_S: Readonly<Record<string, LessonDto>> = {
  'min-cut': {
    topicId: 'min-cut',
    concept:
      'A minimum cut is the smallest set of edges whose removal splits a graph into two parts – the weakest spot of a network. Karger’s algorithm finds it by luck that can be counted: merge the two ends of a random edge again and again until only two groups are left, and the edges between them form a cut. Repeating the trial a few times makes it very likely that one of them finds the smallest cut.',
    analogy:
      'Two groups of close friends connected by only two acquaintances: if you keep pairing up people who know each other at random, the pairs nearly always form inside a group, because there are so many more friendships there than between the groups.',
    steps: [
      'Start a trial: every vertex is a group of its own.',
      'Pick a random edge that joins two different groups (an edge counted 2× is twice as likely).',
      'Merge the two groups; edges that now lie inside one group vanish.',
      'When only two groups are left, count the edges between them: that is this trial’s cut.',
      'Repeat the trial with new random choices and keep the smallest cut.',
    ],
    example:
      'Two clusters ABCD and EFGH of 6 edges each, joined by D-E and C-F. One trial succeeds with a chance of at least 2 / (8·7) = 0.036; in practice it is far higher. With seed 3, 8 trials give cuts 2, 2, 5, 4, 3, 2, 3, 4 – the best is 2, the true minimum (checked by trying all 127 splits).',
    whenToUse: [
      'Finding the weakest point of a network (fewest links whose failure disconnects it)',
      'Splitting a graph into two loosely connected parts (clustering, image segmentation)',
      'Learning how a randomised algorithm can be right with a provable probability',
    ],
    pitfalls: [
      'A single trial is often wrong – the guarantee needs about n² ln n trials',
      'The answer is only probably the minimum; a deterministic check costs much more',
      'Merging must count parallel edges, or the chances are no longer fair',
      'It finds a global cut; for a cut between two given vertices use max flow instead',
    ],
  },
  hungarian: {
    topicId: 'hungarian',
    concept:
      'The assignment problem gives each of n workers exactly one of n jobs at the lowest total cost. The Hungarian algorithm uses one fact: subtracting a number from a whole row or column changes every possible assignment by that same number, so the best one stays the best. It subtracts until n zeros lie in different rows and columns – those zeros are the answer.',
    analogy:
      'Grading on a curve: if every answer to question 3 loses 2 points, the ranking of the students does not change. The algorithm keeps shifting whole rows and columns like that until the best choice is obvious.',
    steps: [
      'Subtract each row’s smallest value from that row.',
      'Subtract each column’s smallest value from that column.',
      'Cover all zeros with as few row and column lines as possible.',
      'If n lines are needed, pick one zero per row and column – done.',
      'Otherwise take the smallest uncovered value k: subtract it from all uncovered values, add it where two lines cross, and cover again.',
    ],
    example:
      'Costs 82 83 69 92 / 77 37 49 92 / 11 69 5 86 / 8 9 98 23. After the row and column reductions 3 lines cover all zeros, so k = 6 is subtracted. Then 4 lines are needed and the zeros give W1→J3, W2→J2, W3→J1, W4→J4 = 69 + 37 + 11 + 23 = 140 – the same as trying all 24 assignments.',
    whenToUse: [
      'Assigning workers to tasks, taxis to riders, or students to projects one-to-one',
      'Matching objects between two video frames (tracking)',
      'Maximising profit: turn each profit p into (largest profit − p) first',
    ],
    pitfalls: [
      'The matrix must be square – add dummy rows or columns of 0 when the counts differ',
      'Covering zeros with the fewest lines is not greedy; it needs a maximum matching',
      'Picking zeros greedily row by row can get stuck; use a matching to choose them',
      'Plain O(n⁴) versions are easy to write; the O(n³) version needs potentials',
    ],
  },
  'min-cost-flow': {
    topicId: 'min-cost-flow',
    concept:
      'Minimum-cost flow sends a fixed amount of flow from a source to a sink through edges that have a capacity and a price per unit, as cheaply as possible. The successive-shortest-path method always sends the next units along the cheapest path that still has room. Back edges with negative prices let later paths take back flow that an earlier path sent the wrong way.',
    analogy:
      'Shipping goods by truck: you fill the cheapest route first, then the next cheapest. If a later order shows that a cheap road would serve it better, you reroute an earlier shipment and get its old fare refunded.',
    steps: [
      'Give every edge u→v (capacity, cost) a back edge v→u with capacity 0 and cost −cost.',
      'Find the cheapest path from source to sink over edges with free room (Bellman-Ford, as costs can be negative).',
      'Push d = the smallest free room on the path (no more than is still needed).',
      'Forward edges gain d, back edges remove d from earlier flow; add d × path cost to the total.',
      'Repeat until the demand is met or no path is left.',
    ],
    example:
      'Edges S>A 2/1, S>B 2/4, S>C 2/2, A>B 2/1, A>T 2/4, B>T 2/1, C>T 2/3 with F = 6: S→A→B→T costs 3 (2 units), S→C→T costs 5 (2 units), then S→B→A→T costs 4 − 1 + 4 = 7 (2 units, undoing A→B). Total 6 + 10 + 14 = 30.',
    whenToUse: [
      'Transport and supply chains: send goods from depots to shops at the lowest cost',
      'Assignment and matching with costs (it generalises the Hungarian algorithm)',
      'Scheduling with capacities and prices, e.g. routing traffic or allocating staff',
    ],
    pitfalls: [
      'Forgetting the back edges: the greedy cheapest paths alone are not optimal',
      'Dijkstra fails on the negative back edges unless you add potentials (as Johnson does)',
      'A negative cycle in the input makes the cheapest flow unbounded',
      'If the network is too small, report how much flow was possible instead of failing',
    ],
  },
  johnson: {
    topicId: 'johnson',
    concept:
      'Johnson’s algorithm finds the shortest distances between all pairs of vertices even when some edges are negative. It gives every vertex a height h(v) with one Bellman-Ford run, then changes each weight to w + h(u) − h(v). All new weights are ≥ 0 and every path between the same two vertices changes by the same amount, so Dijkstra can run from every vertex.',
    analogy:
      'Hiking costs measured as “effort minus height gained”: if you add back each place’s altitude, every slope looks flat or uphill, yet the easiest route between two places stays the same – you only correct by the start and end heights at the end.',
    steps: [
      'Add a helper vertex q with an edge of weight 0 to every vertex.',
      'Run Bellman-Ford from q: h(v) = distance from q. If it still improves after n passes, there is a negative cycle.',
      'Reweight every edge: w′(u, v) = w(u, v) + h(u) − h(v), which is ≥ 0.',
      'Run Dijkstra from every vertex with the new weights.',
      'Turn the results back: d(u, v) = d′(u, v) − h(u) + h(v).',
    ],
    example:
      'For A>B 3, A>C 8, A>E −4, B>D 1, B>E 7, C>B 4, D>A 2, D>C −5, E>D 6 the heights are h = 0, −1, −5, 0, −4 for A–E. A→B becomes 3 + 0 − (−1) = 4. From A, Dijkstra gives d′(A, C) = 2, so d(A, C) = 2 − 0 + (−5) = −3 (A→E→D→C: −4 + 6 − 5).',
    whenToUse: [
      'All-pairs shortest paths on sparse graphs with negative edges',
      'When V·E log V beats Floyd-Warshall’s V³ (few edges per vertex)',
      'Reweighting with potentials, which other algorithms (min-cost flow) also use',
    ],
    pitfalls: [
      'Running Dijkstra on the original negative weights gives wrong answers',
      'Forgetting to undo the reweighting at the end',
      'Negative cycles make shortest paths undefined – detect them and stop',
      'On dense graphs Floyd-Warshall is simpler and just as fast',
    ],
  },
};
