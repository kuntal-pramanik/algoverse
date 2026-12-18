import { Injectable } from '@angular/core';
import { AlgorithmInfo, Frame, MAX_FRAMES, VarValue } from '../../../shared/player/frame';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import {
  EMPTY,
  GridSpec,
  PathAlgorithmId,
  PathState,
  WALL,
  WEIGHT,
  WEIGHT_COST,
} from '../models/pathfinding';
import { Expansion, SearchResult, bidirectional, jumpPointSearch } from './pathfinding-fast';

type Vars = Record<string, VarValue>;

const INFO: Record<PathAlgorithmId, AlgorithmInfo> = {
  bfs: {
    id: 'bfs',
    name: 'Breadth-First Search',
    pseudocode: [
      'queue ← [start]; seen ← {start}',
      'while queue is not empty',
      '  u ← queue.dequeue()',
      '  if u = end: return path(u)',
      '  for v in neighbours(u)   ▸ ↑ → ↓ ←',
      '    if v is not a wall and v ∉ seen',
      '      seen.add(v); parent[v] ← u; queue.enqueue(v)',
      'return "no path"',
    ],
  },
  dfs: {
    id: 'dfs',
    name: 'Depth-First Search',
    pseudocode: [
      'stack ← [start]',
      'while stack is not empty',
      '  u ← stack.pop(); skip if visited; mark u visited',
      '  if u = end: return path(u)',
      '  for v in neighbours(u)',
      '    if v is not a wall and v is not visited',
      '      parent[v] ← u; stack.push(v)',
      'return "no path"',
    ],
  },
  dijkstra: {
    id: 'dijkstra',
    name: "Dijkstra's Algorithm",
    pseudocode: [
      'g[start] ← 0; pq ← {(0, start)}',
      'while pq is not empty',
      '  u ← pq.extractMin()        ▸ lowest g',
      '  if u = end: return path(u)',
      '  for v in neighbours(u)',
      '    alt ← g[u] + cost(v)      ▸ 1, or 5 on a weight',
      '    if alt < g[v]: g[v] ← alt; parent[v] ← u; pq.push(v)',
      'return "no path"',
    ],
  },
  greedy: {
    id: 'greedy',
    name: 'Greedy Best-First Search',
    pseudocode: [
      'pq ← {(h(start), start)}; seen ← {start}',
      'while pq is not empty',
      '  u ← pq.extractMin()        ▸ lowest h = |Δrow| + |Δcol|',
      '  if u = end: return path(u)',
      '  for v in neighbours(u)',
      '    if v is not a wall and v ∉ seen',
      '      seen.add(v); parent[v] ← u; pq.push(v, h(v))',
      'return "no path"',
    ],
  },
  bidirectional: {
    id: 'bidirectional',
    name: 'Bidirectional BFS',
    pseudocode: [
      'ringA ← [start]; ringB ← [end]',
      'while both rings are not empty',
      '  grow the smaller ring by one step',
      '  touched a cell of the other search: join both halves',
      '  otherwise: remember the parent of every new cell',
      '  (finish the ring first, then take the shortest join)',
      '',
      'return "no path"',
    ],
  },
  jps: {
    id: 'jps',
    name: 'Jump Point Search',
    pseudocode: [
      'g[start] ← 0; open ← {(h(start), start)}',
      'while open is not empty',
      '  u ← open.extractMin()      ▸ lowest f = g + h',
      '  if u = end: return path(u)',
      '  for each useful direction from u',
      '    run straight on until a wall, the end or a forced turn',
      '    stopped at v: g[v] ← g[u] + distance; parent[v] ← u; open.push(v)',
      'return "no path"',
    ],
  },
  astar: {
    id: 'astar',
    name: 'A* Search',
    pseudocode: [
      'g[start] ← 0; open ← {(h(start), start)}',
      'while open is not empty',
      '  u ← open.extractMin()      ▸ lowest f = g + h',
      '  if u = end: return path(u)',
      '  for v in neighbours(u)',
      '    tentative ← g[u] + cost(v)',
      '    if tentative < g[v]: g[v] ← tentative; f[v] ← g[v] + h(v); parent[v] ← u',
      'return "no path"',
    ],
  },
};

const INTRO: Record<PathAlgorithmId, string> = {
  bidirectional:
    'Two BFS ripples start at once, one from each end, and meet in the middle. Two small circles cover far less area than one big one, so fewer cells are explored. It ignores weights.',
  jps: 'Jump point search is A* for plain grids. Many routes are equally long, so it follows only one of them: it runs straight on without adding cells to the open set and stops only where a wall forces a decision. It ignores weights.',
  bfs: 'BFS spreads out from the start like a ripple, one ring of cells at a time, so the first time it touches the end it has found a path with the fewest steps. It ignores weights.',
  dfs: 'DFS charges down one direction until it hits a dead end, then backs up. It will find *a* path, but usually a long, winding one – it is not a shortest-path algorithm.',
  dijkstra:
    'Dijkstra always expands the cell with the lowest total cost so far (g). Weighted cells cost 5 to enter, so it happily walks around them when that is cheaper.',
  greedy:
    'Greedy best-first only looks at h – the straight-line (Manhattan) distance to the end. It rushes toward the goal and is fast, but it can be fooled into longer paths.',
  astar:
    'A* combines both ideas: f = g (cost so far) + h (estimated cost to go). Because h never overestimates, A* still finds the cheapest path while exploring far fewer cells than Dijkstra.',
};

/** Tiny binary min-heap keyed by (p, t, seq). */
class MinHeap {
  private readonly a: { i: number; p: number; t: number; s: number }[] = [];
  private seq = 0;
  get size(): number {
    return this.a.length;
  }
  push(i: number, p: number, t = 0): void {
    this.a.push({ i, p, t, s: this.seq++ });
    let k = this.a.length - 1;
    while (k > 0) {
      const parent = (k - 1) >> 1;
      if (!this.less(k, parent)) break;
      [this.a[k], this.a[parent]] = [this.a[parent], this.a[k]];
      k = parent;
    }
  }
  pop(): { i: number; p: number } | undefined {
    if (!this.a.length) return undefined;
    const top = this.a[0];
    const last = this.a.pop()!;
    if (this.a.length) {
      this.a[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < this.a.length && this.less(l, m)) m = l;
        if (r < this.a.length && this.less(r, m)) m = r;
        if (m === k) break;
        [this.a[k], this.a[m]] = [this.a[m], this.a[k]];
        k = m;
      }
    }
    return top;
  }
  private less(x: number, y: number): boolean {
    const a = this.a[x];
    const b = this.a[y];
    return a.p !== b.p ? a.p < b.p : a.t !== b.t ? a.t < b.t : a.s < b.s;
  }
}

/** Pure grid search + maze generation. */
@Injectable({ providedIn: 'root' })
export class PathfindingEngine {
  info(id: PathAlgorithmId): AlgorithmInfo {
    return INFO[id];
  }

  /** Cost of stepping onto a cell. */
  cost(spec: GridSpec, i: number): number {
    return spec.cells[i] === WEIGHT ? WEIGHT_COST : 1;
  }

  neighbours(spec: GridSpec, i: number): number[] {
    const r = Math.floor(i / spec.cols);
    const c = i % spec.cols;
    const out: number[] = [];
    if (r > 0) out.push(i - spec.cols);
    if (c < spec.cols - 1) out.push(i + 1);
    if (r < spec.rows - 1) out.push(i + spec.cols);
    if (c > 0) out.push(i - 1);
    return out.filter((v) => spec.cells[v] !== WALL);
  }

  heuristic(spec: GridSpec, i: number): number {
    const dr = Math.abs(Math.floor(i / spec.cols) - Math.floor(spec.end / spec.cols));
    const dc = Math.abs((i % spec.cols) - (spec.end % spec.cols));
    return dr + dc;
  }

  /** Runs the search and returns the path (cell indices, start → end) or null. */
  search(algo: PathAlgorithmId, spec: GridSpec): SearchResult {
    if (algo === 'bidirectional') return bidirectional(spec, (i) => this.neighbours(spec, i));
    if (algo === 'jps') return jumpPointSearch(spec);
    const n = spec.rows * spec.cols;
    const parent = new Int32Array(n).fill(-1);
    const g = new Float64Array(n).fill(Infinity);
    const closed = new Uint8Array(n);
    const seen = new Uint8Array(n);
    const expansions: Expansion[] = [];
    const h = (i: number) => this.heuristic(spec, i);
    const rc = (i: number) => `(${Math.floor(i / spec.cols)}, ${i % spec.cols})`;
    const build = (end: number): number[] => {
      const path = [end];
      let c = end;
      while (parent[c] !== -1) {
        c = parent[c];
        path.unshift(c);
      }
      return path;
    };
    g[spec.start] = 0;
    seen[spec.start] = 1;

    if (algo === 'bfs' || algo === 'dfs') {
      const list: number[] = [spec.start];
      while (list.length) {
        const u = algo === 'bfs' ? list.shift()! : list.pop()!;
        if (closed[u]) continue;
        closed[u] = 1;
        if (u === spec.end) {
          expansions.push({ u, added: [], vars: { cell: rc(u), steps: g[u] } });
          return { path: build(u), expansions };
        }
        const added: number[] = [];
        const nb = this.neighbours(spec, u);
        for (const v of algo === 'dfs' ? nb.reverse() : nb) {
          if (algo === 'bfs' ? seen[v] : closed[v]) continue;
          seen[v] = 1;
          parent[v] = u;
          g[v] = g[u] + 1;
          list.push(v);
          added.push(v);
        }
        expansions.push({
          u,
          added,
          vars: { cell: rc(u), steps: g[u], [algo === 'bfs' ? 'queue' : 'stack']: list.length },
        });
      }
      return { path: null, expansions };
    }

    const heap = new MinHeap();
    heap.push(spec.start, algo === 'dijkstra' ? 0 : h(spec.start), h(spec.start));
    while (heap.size) {
      const { i: u } = heap.pop()!;
      if (closed[u]) continue;
      closed[u] = 1;
      const vars: Vars =
        algo === 'astar'
          ? { cell: rc(u), g: g[u], h: h(u), 'f = g + h': `${g[u]} + ${h(u)} = ${g[u] + h(u)}` }
          : algo === 'greedy'
            ? { cell: rc(u), 'h = |Δr| + |Δc|': h(u) }
            : { cell: rc(u), g: g[u] };
      if (u === spec.end) {
        expansions.push({ u, added: [], vars });
        return { path: build(u), expansions };
      }
      const added: number[] = [];
      for (const v of this.neighbours(spec, u)) {
        if (closed[v]) continue;
        if (algo === 'greedy') {
          if (seen[v]) continue;
          seen[v] = 1;
          parent[v] = u;
          g[v] = g[u] + this.cost(spec, v);
          heap.push(v, h(v));
          added.push(v);
          continue;
        }
        const alt = g[u] + this.cost(spec, v);
        if (alt < g[v]) {
          g[v] = alt;
          parent[v] = u;
          heap.push(v, algo === 'astar' ? alt + h(v) : alt, h(v));
          added.push(v);
        }
      }
      expansions.push({ u, added, vars: { ...vars, 'open set': heap.size } });
    }
    return { path: null, expansions };
  }

  pathCost(spec: GridSpec, path: readonly number[]): number {
    return path.slice(1).reduce((sum, i) => sum + this.cost(spec, i), 0);
  }

  generate(algo: PathAlgorithmId, spec: GridSpec): Frame<PathState>[] {
    const n = spec.rows * spec.cols;
    const { path, expansions } = this.search(algo, spec);
    const marks = new Array<string>(n).fill('.');
    const frames: Frame<PathState>[] = [];
    let visited = 0;
    const frontier = () => marks.reduce((k, m) => (m === 'f' ? k + 1 : k), 0);
    const snap = (
      note: string,
      line: number,
      vars: Vars,
      pathLength = 0,
      cost = 0,
      found: boolean | null = null,
    ) =>
      frames.push({
        state: { marks: marks.join(''), visited, frontier: frontier(), pathLength, cost, found },
        note,
        line,
        vars: { ...vars, visited },
      });

    snap(`${INTRO[algo]} Press play to watch it search.`, -1, {
      start: this.label(spec, spec.start),
      end: this.label(spec, spec.end),
    });
    marks[spec.start] = 'f';
    snap(
      algo === 'bidirectional'
        ? `Start one ripple at ${this.label(spec, spec.start)} and another at the end cell ${this.label(spec, spec.end)}.`
        : `Put the start cell ${this.label(spec, spec.start)} into the ${algo === 'bfs' ? 'queue' : algo === 'dfs' ? 'stack' : 'priority queue'}.`,
      0,
      {},
    );

    const budget = Math.min(MAX_FRAMES - 80, 220);
    const batch = Math.max(1, Math.ceil(expansions.length / budget));
    let current = -1;
    let settled = 'v'; // mark the current cell gets once the search moves on
    for (let k = 0; k < expansions.length; k += batch) {
      const chunk = expansions.slice(k, k + batch);
      for (const ev of chunk) {
        if (current >= 0) marks[current] = settled;
        marks[ev.u] = 'c';
        current = ev.u;
        settled = ev.back ? 'b' : 'v';
        visited++;
        for (const a of ev.added) if (marks[a] === '.') marks[a] = 'f';
      }
      const last = chunk[chunk.length - 1];
      const isGoal = !!path && k + batch >= expansions.length;
      snap(
        isGoal
          ? algo === 'bidirectional'
            ? `The two ripples touch after exploring ${visited} cells – join both halves.`
            : `Reached the end cell ${this.label(spec, spec.end)} after exploring ${visited} cells!`
          : batch > 1
            ? `Explored ${chunk.length} more cells (now at ${last.vars['cell']}); ${last.added.length} new neighbour(s) joined the frontier.`
            : algo === 'jps'
              ? `From ${last.vars['cell']}, run straight in every useful direction (${last.vars['cells scanned']} cells scanned): ${last.added.length ? `${last.added.length} jump point(s) join the frontier.` : 'all runs end at a wall.'}`
              : `Expand cell ${last.vars['cell']}: ${last.added.length ? `${last.added.length} new neighbour(s) join the frontier (teal).` : 'no new neighbours – this branch is exhausted.'}`,
        isGoal ? 3 : 2,
        last.vars,
      );
    }
    if (current >= 0) marks[current] = settled;

    if (!path) {
      snap(
        `The frontier is empty and the end was never reached – walls block every route. ${visited} cells explored.`,
        7,
        {},
        0,
        0,
        false,
      );
      return frames;
    }
    const cost = this.pathCost(spec, path);
    const step = Math.max(1, Math.ceil(path.length / 40));
    for (let k = 0; k < path.length; k += step) {
      path.slice(k, k + step).forEach((i) => (marks[i] = 'p'));
      const shown = Math.min(path.length, k + step);
      snap(
        `Trace parent pointers to draw the path: ${shown} of ${path.length} cells.`,
        3,
        { 'path cells': shown },
        shown - 1,
        0,
        null,
      );
    }
    snap(
      `Done! ${INFO[algo].name} explored ${visited} cells and found a path of ${path.length - 1} steps with total cost ${cost}` +
        (algo === 'dfs' || algo === 'greedy'
          ? ' – not guaranteed to be the shortest.'
          : algo === 'bfs' || algo === 'bidirectional' || algo === 'jps'
            ? ' (fewest steps; weights ignored).'
            : ' – guaranteed cheapest.'),
      3,
      { steps: path.length - 1, cost },
      path.length - 1,
      cost,
      true,
    );
    return frames;
  }

  label(spec: GridSpec, i: number): string {
    return `(${Math.floor(i / spec.cols)}, ${i % spec.cols})`;
  }

  // ── grid builders ─────────────────────────────────────────────────

  /** Deterministic starter layout: two walls with gaps and a few weights. */
  starter(rows: number, cols: number): GridSpec {
    const cells = new Array<number>(rows * cols).fill(EMPTY);
    const c1 = Math.floor(cols / 3);
    const c2 = Math.floor((2 * cols) / 3);
    for (let r = 0; r < rows; r++) {
      if (r !== rows - 3) cells[r * cols + c1] = WALL;
      if (r !== 2) cells[r * cols + c2] = WALL;
    }
    for (let r = 4; r < rows - 4; r++) cells[r * cols + Math.floor(cols / 2)] = WEIGHT;
    const mid = Math.floor(rows / 2);
    return { rows, cols, cells, start: mid * cols + 3, end: mid * cols + cols - 4 };
  }

  /** Perfect maze via randomized depth-first carving. */
  maze(rows: number, cols: number, seed: number): GridSpec {
    const rand = seededRandom(seed);
    const cells = new Array<number>(rows * cols).fill(WALL);
    const maxR = rows - 2 - ((rows - 2) % 2 === 0 ? 1 : 0);
    const maxC = cols - 2 - ((cols - 2) % 2 === 0 ? 1 : 0);
    const id = (r: number, c: number) => r * cols + c;
    const stack: [number, number][] = [[1, 1]];
    cells[id(1, 1)] = EMPTY;
    while (stack.length) {
      const [r, c] = stack[stack.length - 1];
      const options = (
        [
          [r - 2, c],
          [r + 2, c],
          [r, c - 2],
          [r, c + 2],
        ] as [number, number][]
      ).filter(
        ([nr, nc]) => nr >= 1 && nc >= 1 && nr <= maxR && nc <= maxC && cells[id(nr, nc)] === WALL,
      );
      if (!options.length) {
        stack.pop();
        continue;
      }
      const [nr, nc] = options[randomInt(rand, 0, options.length - 1)];
      cells[id((r + nr) / 2, (c + nc) / 2)] = EMPTY;
      cells[id(nr, nc)] = EMPTY;
      stack.push([nr, nc]);
    }
    return { rows, cols, cells, start: id(1, 1), end: id(maxR, maxC) };
  }

  /** Random scattered walls (start/end kept clear). */
  scatter(spec: GridSpec, seed: number, density = 0.27): GridSpec {
    const rand = seededRandom(seed);
    const cells = spec.cells.map((_, i) =>
      i === spec.start || i === spec.end
        ? EMPTY
        : rand() < density
          ? WALL
          : rand() < 0.06
            ? WEIGHT
            : EMPTY,
    );
    return { ...spec, cells };
  }
}
