/** Sudoku puzzles (0 = empty). Chosen to solve by plain backtracking well within the frame cap. */
export const SUDOKU_PUZZLES = {
  easy: [
    '530070000',
    '600195000',
    '098000060',
    '800060003',
    '400803001',
    '700020006',
    '060000280',
    '000419005',
    '000080079',
  ],
  medium: [
    '000260701',
    '680070090',
    '190004500',
    '820100040',
    '004602900',
    '050003028',
    '009300074',
    '040050036',
    '703018000',
  ],
} as const;

export const BACKTRACKING_DEFAULTS = {
  queens: 6,
  hanoiDisks: 3,
  subsetItems: [1, 2, 3],
} as const;

/** Rat in a maze: 1 = open, 0 = wall. Start top-left, exit bottom-right. */
export const MAZE_PRESETS = {
  classic: [
    [1, 0, 0, 0, 0],
    [1, 1, 0, 1, 1],
    [0, 1, 1, 1, 0],
    [1, 1, 0, 1, 0],
    [0, 1, 0, 1, 1],
  ],
  winding: [
    [1, 1, 1, 0, 1, 1],
    [0, 0, 1, 0, 1, 0],
    [1, 1, 1, 0, 1, 1],
    [1, 0, 0, 1, 0, 1],
    [1, 1, 1, 1, 0, 1],
    [0, 0, 0, 1, 1, 1],
  ],
  blocked: [
    [1, 1, 0, 0],
    [0, 1, 1, 0],
    [1, 0, 1, 0],
    [1, 1, 0, 1],
  ],
} as const;

/** Graph colouring presets with hand-placed coordinates. */
export const COLORING_GRAPHS = {
  map: {
    nodes: [
      { id: 'A', x: 80, y: 60 },
      { id: 'B', x: 240, y: 40 },
      { id: 'C', x: 380, y: 90 },
      { id: 'D', x: 160, y: 190 },
      { id: 'E', x: 320, y: 220 },
      { id: 'F', x: 60, y: 300 },
      { id: 'G', x: 240, y: 330 },
    ],
    edges: [
      ['A', 'B'],
      ['A', 'D'],
      ['A', 'F'],
      ['B', 'C'],
      ['B', 'D'],
      ['B', 'E'],
      ['C', 'E'],
      ['D', 'E'],
      ['D', 'F'],
      ['D', 'G'],
      ['E', 'G'],
    ],
  },
  wheel: {
    nodes: [
      { id: 'H', x: 220, y: 190 },
      { id: 'A', x: 220, y: 50 },
      { id: 'B', x: 353, y: 147 },
      { id: 'C', x: 302, y: 303 },
      { id: 'D', x: 138, y: 303 },
      { id: 'E', x: 87, y: 147 },
    ],
    edges: [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D'],
      ['D', 'E'],
      ['E', 'A'],
      ['H', 'A'],
      ['H', 'B'],
      ['H', 'C'],
      ['H', 'D'],
      ['H', 'E'],
    ],
  },
  bipartite: {
    nodes: [
      { id: 'A', x: 80, y: 60 },
      { id: 'B', x: 80, y: 180 },
      { id: 'C', x: 80, y: 300 },
      { id: 'X', x: 320, y: 60 },
      { id: 'Y', x: 320, y: 180 },
      { id: 'Z', x: 320, y: 300 },
    ],
    edges: [
      ['A', 'X'],
      ['A', 'Y'],
      ['B', 'Y'],
      ['B', 'Z'],
      ['C', 'X'],
      ['C', 'Z'],
    ],
  },
} as const;

export const WORD_SEARCH_BOARD = ['ABCE', 'SFCS', 'ADEE'] as const;

export const PUZZLE_DEFAULTS = {
  colors: 3,
  knightSize: 5,
  combination: { candidates: [2, 3, 5], target: 8 },
  word: 'ABCCED',
} as const;
