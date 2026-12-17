import { LessonDto } from '../../models/lesson';

/** Lessons for: races, practice tasks and code sandboxes. */
export const LESSONS_H: Readonly<Record<string, LessonDto>> = {
  'search-race': {
    topicId: 'search-race',
    concept:
      'Two search algorithms look for the same number in the same sorted list, one look at a time. You see directly why halving the range beats checking every element – and when it does not matter.',
    analogy:
      'Two people look up the same name in a phone book: one reads every line, one opens it in the middle.',
    steps: [
      'Choose an algorithm for each lane.',
      'Type your own list and the number to find.',
      'Step through: both lanes take one step at a time.',
      'Compare the number of looks at the end.',
    ],
    example:
      '12 numbers, looking for the 10th: linear search needs 10 looks, binary search at most 4.',
    whenToUse: [
      'Deciding which search fits your data',
      'Seeing the effect of outliers on interpolation search',
    ],
    pitfalls: [
      'One example proves nothing: try the first, the last and a missing number too',
      'Binary search needs sorted data – sorting first has its own price',
    ],
  },
  'path-race': {
    topicId: 'path-race',
    concept:
      'Two path searches explore the same grid. Both usually find a way, but one may explore far more cells. A* wins against Dijkstra whenever its guess of the remaining distance points in a useful direction.',
    analogy:
      'Two people search for the exit of a park: one checks everything nearby first, the other walks towards the gate.',
    steps: [
      'Pick the two searches and a grid.',
      'Watch how the explored area grows in each lane.',
      'Compare explored cells, path length and path cost.',
      'Change the variant to get another maze or other walls.',
    ],
    example:
      'Open field: Dijkstra explores a wide circle, A* little more than the direct way. In a maze both are similar.',
    whenToUse: [
      'Choosing a path search for a game or a map',
      'Understanding what a heuristic really saves',
    ],
    pitfalls: [
      'Fewer explored cells is worth nothing if the path is worse – compare the cost as well',
      'BFS, bidirectional and jump point search ignore slow cells',
    ],
  },
  'graph-race': {
    topicId: 'graph-race',
    concept:
      'Two graph algorithms run on the same road map. Some pairs reach the same result in different ways (Prim and Kruskal), others answer different questions with almost the same code (Prim and Dijkstra).',
    analogy:
      'Two builders connect the same villages: one extends a single network, the other joins the cheapest pieces.',
    steps: [
      'Choose two algorithms and a graph.',
      'Follow the explanations in both lanes.',
      'Look at the tree edges each one keeps.',
      'Change the start vertex and compare again.',
    ],
    example:
      'Prim and Kruskal on the city map: the total weight is the same, the order of the edges is not.',
    whenToUse: ['Telling similar algorithms apart', 'Preparing for exams and interviews'],
    pitfalls: [
      'The number of animation steps is not the running time – it only shows how much happens',
      'Prim builds the cheapest network, Dijkstra the shortest routes: the trees can differ',
    ],
  },
  'tree-race': {
    topicId: 'tree-race',
    concept:
      'The same keys go into two search trees. A plain tree depends on luck: sorted keys turn it into a long list. Balanced trees rotate nodes so that every search stays short.',
    analogy:
      'Stacking books: one person always puts the next book on top, the other rebuilds the pile so nothing is far down.',
    steps: [
      'Choose two kinds of trees.',
      'Enter the keys in the order they should arrive.',
      'Watch the insertions and rotations.',
      'Compare the height and the looks needed to find every key.',
    ],
    example: 'Keys 10, 20 … 70: the plain tree has height 7, the AVL tree height 3.',
    whenToUse: [
      'Seeing why databases and maps use balanced trees',
      'Comparing strict (AVL) and relaxed (red-black) balance',
    ],
    pitfalls: [
      'With random keys a plain tree is often good enough',
      'Balance costs rotations on every change',
    ],
  },
  'search-sandbox': {
    topicId: 'search-sandbox',
    concept:
      'Write your own search in JavaScript. The list is hidden: your code can only turn over one card at a time with peek(i). The page shows every look your code makes and checks the answer.',
    analogy: 'A guessing game with face-down cards: the fewer you turn over, the better.',
    steps: [
      'Start from an example or clear the editor.',
      'Use n, target and peek(i); return the position or −1.',
      'Press Run and watch your own looks.',
      'Try the first, the last and a missing number.',
    ],
    example:
      'for (let i = 0; i < n; i++) if (peek(i) === target) return i; return -1; – that is linear search.',
    whenToUse: ['Practising loops and edge cases', 'Finding the bug in a binary search'],
    pitfalls: [
      'Off by one: lo < hi and lo <= hi are not the same',
      'Forgetting to return −1 when the number is missing',
    ],
  },
  'graph-sandbox': {
    topicId: 'graph-sandbox',
    concept:
      'Write your own graph traversal. Your code asks for neighbours and visits vertices; the page draws each call, checks that everything was visited once, and tells you what kind of order you produced.',
    analogy: 'Planning a walk through a museum so that you see every room exactly once.',
    steps: [
      'Start with visit(start).',
      'Ask neighbours(v) for the next rooms.',
      'Remember what you have already planned to visit.',
      'Press Run and read the verdict.',
    ],
    example:
      'With a queue you get breadth-first order, with recursion or a stack depth-first order.',
    whenToUse: ['Understanding what separates BFS from DFS', 'Trying a strategy of your own'],
    pitfalls: [
      'Mark a vertex when you put it on the list, not when you take it off – otherwise it is visited twice',
      'Without marks the walk never ends in a graph with cycles',
    ],
  },
  'dp-sandbox': {
    topicId: 'dp-sandbox',
    concept:
      'Write the code that fills a dynamic programming table. Every set(row, col, value) appears in the table, together with the cells you read before. If the answer is wrong, the page shows the first wrong cell.',
    analogy: 'Filling a spreadsheet with a formula and checking it cell by cell.',
    steps: [
      'Choose a problem.',
      'Fill the border cells first.',
      'Write the rule for all other cells with get and set.',
      'Run it, and follow the first wrong cell back to the mistake.',
    ],
    example: 'Climbing stairs: set(0, i, get(0, i − 1) + get(0, i − 2)).',
    whenToUse: ['Turning a recurrence into code', 'Practising the right order of filling'],
    pitfalls: [
      'Reading a cell before it is filled – the order of the loops matters',
      'Forgetting the borders (empty word, first row, first column)',
    ],
  },
  'graph-practice': {
    topicId: 'graph-practice',
    concept:
      'You play the algorithm: click the vertex that BFS, DFS, Dijkstra, Prim or a topological sort would take next. Every choice the algorithm allows is accepted, and wrong ones are explained.',
    analogy:
      'Practising chess moves with a patient partner who tells you why a move does not work.',
    steps: [
      'Choose the algorithm.',
      'Click the next vertex in the drawing.',
      'Read why it was right, or what speaks against it.',
      'Stuck? "Show me" solves one step.',
      'Replay the whole order at the end.',
    ],
    example: 'Dijkstra from A with roads A–B 4 and A–C 3: click C first, because 3 < 4.',
    whenToUse: [
      'Checking whether you really understood an algorithm',
      'Preparing for written exams',
    ],
    pitfalls: [
      'Mixing up Prim (cheapest single edge) and Dijkstra (shortest total distance)',
      'In DFS the next vertex belongs to the last one visited, not to the first',
    ],
  },
  'tree-practice': {
    topicId: 'tree-practice',
    concept:
      'Click the nodes of a tree in the order of a traversal: inorder, preorder, postorder or level order. Each click is checked right away.',
    analogy:
      'Finding your way through a family tree with a fixed rule: parents first, children first, or row by row.',
    steps: [
      'Choose the traversal.',
      'Click the first node it would output.',
      'Continue until every node is numbered.',
      'Enter other keys for another tree.',
    ],
    example: 'Root 2 with children 1 and 3: inorder 1 2 3, preorder 2 1 3, postorder 1 3 2.',
    whenToUse: ['Learning the four traversals by heart', 'Checking exercises from a book'],
    pitfalls: [
      'Inorder does not start at the root but at the leftmost node',
      'A node with only a right child is visited before that child in inorder',
    ],
  },
  'dp-practice': {
    topicId: 'dp-practice',
    concept:
      'Fill a dynamic programming table yourself, one cell at a time. After each value the page shows the calculation, and after a wrong one the rule.',
    analogy: 'Solving a crossword where every answer follows from its neighbours.',
    steps: [
      'Read the question of the problem.',
      'Look at the cells above, left and diagonal.',
      'Apply the rule and type the value.',
      'The last cell is the answer to the whole problem.',
    ],
    example: 'CAT and CART: first cell C = C, so 0 + 1 = 1.',
    whenToUse: ['Understanding a recurrence before writing code', 'Preparing for written exams'],
    pitfalls: [
      'Using the diagonal + 1 although the letters differ',
      'Confusing "larger of both" (common subsequence) with "smallest + 1" (edit distance)',
    ],
  },
};
