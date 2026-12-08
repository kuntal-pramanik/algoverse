import { LessonDto } from '../../models/lesson';

/** Lessons for new topics in: graphs, geometry. */
export const LESSONS_C: Readonly<Record<string, LessonDto>> = {
  'connected-components': {
    topicId: 'connected-components',
    concept:
      'A connected component is a group of vertices that can all reach each other through edges. Many graphs are really several separate pieces, and counting or labelling those pieces is often the first step of a bigger problem.',
    analogy:
      'Like islands on a map: you can walk anywhere on your own island, but you need a boat to reach another one.',
    steps: [
      'Give every vertex an empty label.',
      'Pick any vertex without a label and start a new component number.',
      'Run BFS (or DFS) from it, giving every vertex it reaches the same number.',
      'When the search runs out, that island is complete.',
      'Repeat until every vertex has a label – the last number is the count.',
    ],
    example:
      'Edges A–B, B–C, D–E and a lonely F → BFS from A labels {A, B, C}; from D labels {D, E}; F is alone → 3 components.',
    whenToUse: [
      'Counting islands in a grid or network',
      'Checking if a graph is connected before running an MST',
      'Grouping friends, pixels or servers that touch each other',
    ],
    pitfalls: [
      'For directed graphs this gives weakly connected pieces – use SCC for "reach each other along arrows"',
      'Forgetting to start a new search from every unlabelled vertex misses isolated vertices',
    ],
  },
  'graph-cycle': {
    topicId: 'graph-cycle',
    concept:
      'A cycle is a route that starts and ends at the same vertex. Detecting one matters because many algorithms (topological sort, deadlock checks, dependency resolution) only work on graphs without cycles.',
    analogy:
      'Like noticing you have walked past the same shop twice – you must be going round in a loop.',
    steps: [
      'Colour every vertex white (unvisited).',
      'Start a DFS; colour a vertex grey while it is on the current path.',
      'Directed graph: an arrow into a grey vertex means you came back to your own path – a cycle.',
      'Undirected graph: an edge to an already visited vertex that is not the one you came from is a cycle.',
      'Colour a vertex black when all its neighbours are done; if DFS finishes without a hit, there is no cycle.',
    ],
    example:
      'A→B, B→C, C→A: DFS goes A (grey) → B (grey) → C (grey); C→A points to grey A → cycle A→B→C→A.',
    whenToUse: [
      'Validating that dependencies or prerequisites form a DAG',
      'Deadlock detection in wait-for graphs',
      'Checking a graph is a tree (connected and acyclic)',
    ],
    pitfalls: [
      'In directed graphs, reaching a black vertex is NOT a cycle – only grey ones count',
      'In undirected graphs the edge back to the parent must be skipped, or every edge looks like a cycle',
    ],
  },
  bipartite: {
    topicId: 'bipartite',
    concept:
      'A graph is bipartite if its vertices can be split into two groups so that every edge goes between the groups, never inside one. This is exactly the graphs that can be coloured with two colours, and the ones with no odd-length cycle.',
    analogy:
      'Like a dance class where every pair is one leader and one follower – two leaders never pair up.',
    steps: [
      'Pick an uncoloured vertex and give it colour 0.',
      'BFS outwards: every neighbour gets the opposite colour.',
      'If a neighbour already has the SAME colour as the current vertex, stop – not bipartite.',
      'Repeat from any remaining uncoloured vertex (other components).',
      'If no conflict ever appears, the two colours are the two sides.',
    ],
    example:
      'Square A–B–C–D–A: A=0, B=1, D=1, C=0 → every edge joins 0 and 1 → bipartite. Triangle A–B–C: A=0, B=1, C=1 but B–C share colour → not bipartite.',
    whenToUse: [
      'Matching problems (jobs ↔ workers, students ↔ projects)',
      'Scheduling with two shifts or two rooms',
      'Detecting odd cycles',
    ],
    pitfalls: [
      'Remember to start a new BFS in every component',
      'A single self-loop or triangle makes the whole graph non-bipartite',
    ],
  },
  'floyd-warshall': {
    topicId: 'floyd-warshall',
    concept:
      'Floyd-Warshall computes the shortest distance between every pair of vertices at once. It keeps a distance table and, one vertex at a time, asks: "is it shorter to go through this vertex?" After allowing every vertex as a stop-over, the table is final.',
    analogy:
      'Like updating a road atlas: each time a new town opens as a rest stop, you check whether routes through it beat the routes you knew.',
    steps: [
      'Fill the table with direct edge weights, 0 on the diagonal and ∞ where there is no edge.',
      'Pick a vertex k as the newly allowed stop-over.',
      'For every pair (i, j): if dist[i][k] + dist[k][j] < dist[i][j], update it.',
      'Repeat for every k.',
      'If any dist[v][v] becomes negative, the graph has a negative cycle.',
    ],
    example: 'A→B 3, B→C 2, A→C 9: with k = B, dist[A][C] = min(9, 3 + 2) = 5.',
    whenToUse: [
      'Small or dense graphs where you need all pairs',
      'Graphs with negative edges (but no negative cycles)',
      'Transitive closure – "can i reach j at all?"',
    ],
    pitfalls: [
      'O(V³) time and O(V²) memory – too slow for big sparse graphs (run Dijkstra from each vertex instead)',
      'The k loop must be the OUTERMOST loop',
    ],
  },
  scc: {
    topicId: 'scc',
    concept:
      'In a directed graph, a strongly connected component is a group where every vertex can reach every other by following the arrows. Kosaraju finds them with two depth-first searches: one on the graph, one on the graph with every arrow reversed.',
    analogy:
      'Like one-way streets in a city: a neighbourhood where you can drive from any house to any other and back is one component.',
    steps: [
      'DFS the whole graph and push each vertex onto a stack when it finishes.',
      'Reverse every edge.',
      'Pop vertices from the stack (latest finisher first).',
      'If a popped vertex has no group yet, DFS from it in the reversed graph – everything reached is one SCC.',
      'Continue until the stack is empty.',
    ],
    example:
      'A→B, B→A, B→C: pass 1 finishes C, then B, then A. Reversed: B→A, A→B, C→B. Pop A → reaches {A, B}; pop C → {C}. Two SCCs.',
    whenToUse: [
      'Finding groups of mutually linked web pages or modules',
      'Condensing a graph into a DAG of components',
      '2-SAT and dependency analysis',
    ],
    pitfalls: [
      'Pass 2 must use the REVERSED graph and the reverse finishing order',
      'For undirected graphs just use connected components',
    ],
  },
  articulation: {
    topicId: 'articulation',
    concept:
      "A bridge is an edge, and an articulation point a vertex, whose removal splits the graph into more pieces. Tarjan's algorithm finds them all in one DFS by tracking, for every vertex, how far back up the DFS tree its subtree can reach (the low-link).",
    analogy:
      'Like the only bridge to an island or the single router linking two offices – if it fails, the network falls apart.',
    steps: [
      'Run DFS and give every vertex a discovery time disc[v].',
      'low[v] starts as disc[v]; a back edge to an ancestor lowers it.',
      'After visiting a child c, set low[v] = min(low[v], low[c]).',
      'If low[c] > disc[v], the edge v–c is a bridge.',
      'If low[c] ≥ disc[v] (and v is not the root), v is an articulation point; the root counts if it has 2+ DFS children.',
    ],
    example:
      'Triangle A–B–C plus C–D: DFS times A1 B2 C3 D4. low[D] = 4 > disc[C] = 3 → C–D is a bridge, and C is an articulation point.',
    whenToUse: [
      'Finding single points of failure in networks',
      'Planning redundant links',
      'Biconnected component decomposition',
    ],
    pitfalls: [
      'Skip only the edge you came from, not every edge to the parent vertex (matters with parallel edges)',
      'The DFS root needs its own rule: 2 or more children',
    ],
  },
  'max-flow': {
    topicId: 'max-flow',
    concept:
      'Maximum flow asks how much can travel from a source to a sink through a network whose edges have capacities. Edmonds-Karp keeps finding a path that still has spare capacity, pushes as much as that path allows, and stops when no such path exists.',
    analogy:
      'Like water pipes from a reservoir to a city: each pipe has a maximum rate, and you want the most water per second to arrive.',
    steps: [
      'Start with zero flow on every edge.',
      'BFS in the residual graph (spare capacity forward, current flow backward) to find the shortest s → t path.',
      'The bottleneck is the smallest spare capacity on that path.',
      'Push the bottleneck along the path (cancelling flow on backward steps).',
      'Repeat until BFS cannot reach t; the reachable vertices define the minimum cut.',
    ],
    example:
      'S→A 5, A→T 3, S→B 2, B→T 4: path S-A-T pushes 3, path S-B-T pushes 2 → max flow 5 = cut {A→T 3, S→B 2}.',
    whenToUse: [
      'Network bandwidth and traffic planning',
      'Bipartite matching (jobs to workers)',
      'Image segmentation via min cut',
    ],
    pitfalls: [
      'Forgetting backward residual edges gives a wrong (non-maximal) answer',
      'Capacities must be non-negative; the flow on each edge may not exceed its capacity',
    ],
  },
  'convex-hull': {
    topicId: 'convex-hull',
    concept:
      'The convex hull of a set of points is the smallest convex polygon that contains them all. The key tool is the cross product, which tells whether three points make a left turn, a right turn or a straight line.',
    analogy: 'Like stretching a rubber band around nails on a board and letting it snap tight.',
    steps: [
      'Graham: pick the lowest point and sort the rest by angle around it.',
      'Walk through them with a stack; for each new point compute the cross product of the last two stack points and it.',
      'Right turn (≤ 0) → pop the top, it is inside; left turn → push the new point.',
      'Jarvis: start at the leftmost point and repeatedly pick the point that leaves all others on the left.',
      'Stop when you return to the start – the stack / chosen points form the hull.',
    ],
    example:
      'Points (0,0), (4,0), (2,1), (2,4): cross((0,0),(4,0),(2,1)) > 0 but (2,1) is later popped because (4,0)→(2,1)→(2,4) turns right → hull (0,0), (4,0), (2,4).',
    whenToUse: [
      'Collision detection and shape boundaries',
      'Finding the farthest pair of points',
      'Preprocessing for geometric algorithms (GIS, robotics)',
    ],
    pitfalls: [
      'Collinear points need a consistent rule (keep or drop)',
      'Jarvis is O(n·h) – slow when many points are on the hull; Graham is O(n log n)',
    ],
  },
  'closest-pair': {
    topicId: 'closest-pair',
    concept:
      'Given many points, find the two that are closest. Comparing every pair takes O(n²); divide and conquer splits the points by x, solves both halves, and then only has to check a thin strip around the dividing line, giving O(n log n).',
    analogy:
      'Like finding the two nearest houses in a country: solve the west and the east separately, then only check houses near the border.',
    steps: [
      'Sort the points by x.',
      'If there are 3 or fewer points, compare every pair directly.',
      'Split at the median x and solve the left and right halves recursively.',
      'Let d be the smaller of the two answers; keep only points within d of the dividing line.',
      'Sort that strip by y and compare each point with the next few whose y-difference is below d.',
    ],
    example:
      'Left half best d = 5, right half best d = 4 → d = 4. Points at x = 49 and x = 51 lie in the strip; their distance 3 < 4 becomes the answer.',
    whenToUse: [
      'Collision warnings for planes or ships',
      'Clustering and nearest-neighbour preprocessing',
      'Classic example of divide-and-conquer design',
    ],
    pitfalls: [
      'Forgetting the strip step misses pairs that straddle the dividing line',
      'The strip check must stop once Δy ≥ d, otherwise it degrades to O(n²)',
    ],
  },
};
