import type { VarValue } from '../../../shared/player/frame';
import { GridSpec, WALL } from '../models/pathfinding';

export interface Expansion {
  readonly u: number;
  readonly added: readonly number[];
  readonly vars: Record<string, VarValue>;
  /** Expanded by the search that starts at the end cell (bidirectional search). */
  readonly back?: boolean;
}
export interface SearchResult {
  readonly path: number[] | null;
  readonly expansions: Expansion[];
}

const cell = (spec: GridSpec, i: number) => `(${Math.floor(i / spec.cols)}, ${i % spec.cols})`;

/** Two BFS ripples, one from each end; each turn grows the smaller one by a full ring. */
export function bidirectional(
  spec: GridSpec,
  neighbours: (i: number) => readonly number[],
): SearchResult {
  const n = spec.rows * spec.cols;
  const dist = [new Int32Array(n).fill(-1), new Int32Array(n).fill(-1)];
  const parent = [new Int32Array(n).fill(-1), new Int32Array(n).fill(-1)];
  const ring = [[spec.start], [spec.end]];
  dist[0][spec.start] = 0;
  dist[1][spec.end] = 0;
  const expansions: Expansion[] = [];
  let best = Infinity;
  let meet: [number, number] | null = null;
  while (!meet && ring[0].length && ring[1].length) {
    const s = ring[0].length <= ring[1].length ? 0 : 1;
    const next: number[] = [];
    for (const u of ring[s]) {
      const added: number[] = [];
      for (const v of neighbours(u)) {
        if (dist[1 - s][v] >= 0 && dist[s][u] + 1 + dist[1 - s][v] < best) {
          best = dist[s][u] + 1 + dist[1 - s][v];
          meet = s === 0 ? [u, v] : [v, u];
        }
        if (dist[s][v] >= 0) continue;
        dist[s][v] = dist[s][u] + 1;
        parent[s][v] = u;
        next.push(v);
        added.push(v);
      }
      expansions.push({
        u,
        added,
        back: s === 1,
        vars: { cell: cell(spec, u), from: s ? 'end' : 'start', steps: dist[s][u] },
      });
    }
    ring[s] = next;
  }
  if (!meet) return { path: null, expansions };
  const path: number[] = [];
  for (let c = meet[0]; c !== -1; c = parent[0][c]) path.unshift(c);
  for (let c = meet[1]; c !== -1; c = parent[1][c]) path.push(c);
  return { path, expansions };
}

/**
 * Jump point search for 4-way movement. Of all equally short routes it only follows the one that
 * moves vertically first, so a horizontal run may turn only where a wall forbids the other route.
 */
export function jumpPointSearch(spec: GridSpec): SearchResult {
  const { rows, cols, cells, start, end } = spec;
  const DR = [-1, 0, 1, 0];
  const DC = [0, 1, 0, -1];
  const open = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < rows && c < cols && cells[r * cols + c] !== WALL;
  const h = (i: number) =>
    Math.abs(Math.floor(i / cols) - Math.floor(end / cols)) + Math.abs((i % cols) - (end % cols));
  let scanned = 0;

  /** Vertical turns that a horizontal run must consider at (r, c), coming from column c − dc. */
  const forced = (r: number, c: number, dc: number): number[] =>
    [0, 2].filter((d) => open(r + DR[d], c) && !open(r + DR[d], c - dc));

  const jump = (r: number, c: number, d: number): number => {
    for (;;) {
      r += DR[d];
      c += DC[d];
      if (!open(r, c)) return -1;
      scanned++;
      const i = r * cols + c;
      if (i === end) return i;
      if (d === 1 || d === 3) {
        if (forced(r, c, DC[d]).length) return i;
      } else if (jump(r, c, 1) >= 0 || jump(r, c, 3) >= 0) return i;
    }
  };

  // a state is a cell plus the direction it was entered in (4 = start)
  const g = new Map<number, number>();
  const parent = new Map<number, number>();
  const closed = new Set<number>();
  const heap: { key: number; f: number; h: number }[] = [];
  const push = (key: number, cost: number) => {
    const i = Math.floor(key / 5);
    heap.push({ key, f: cost + h(i), h: h(i) });
  };
  const expansions: Expansion[] = [];
  g.set(start * 5 + 4, 0);
  push(start * 5 + 4, 0);
  while (heap.length) {
    let m = 0;
    for (let k = 1; k < heap.length; k++)
      if (heap[k].f < heap[m].f || (heap[k].f === heap[m].f && heap[k].h < heap[m].h)) m = k;
    const { key } = heap.splice(m, 1)[0];
    if (closed.has(key)) continue;
    closed.add(key);
    const u = Math.floor(key / 5);
    const dir = key % 5;
    const [r, c] = [Math.floor(u / cols), u % cols];
    const cost = g.get(key)!;
    const before = scanned;
    const vars = { cell: cell(spec, u), g: cost, h: h(u), 'f = g + h': cost + h(u) };
    if (u === end) {
      expansions.push({ u, added: [], vars });
      const path = [u];
      for (let k = key; parent.has(k); k = parent.get(k)!) {
        const to = Math.floor(parent.get(k)! / 5);
        const step = Math.floor(path[0] / cols) === Math.floor(to / cols) ? 1 : cols;
        while (path[0] !== to) path.unshift(path[0] + (to > path[0] ? step : -step));
      }
      return { path, expansions };
    }
    const dirs =
      dir === 4
        ? [0, 1, 2, 3]
        : dir === 1 || dir === 3
          ? [dir, ...forced(r, c, DC[dir])]
          : [dir, 1, 3];
    const added: number[] = [];
    for (const d of dirs) {
      const v = jump(r, c, d);
      if (v < 0) continue;
      const alt = cost + Math.abs(Math.floor(v / cols) - r) + Math.abs((v % cols) - c);
      const next = v * 5 + d;
      if (alt >= (g.get(next) ?? Infinity)) continue;
      g.set(next, alt);
      parent.set(next, key);
      push(next, alt);
      added.push(v);
    }
    expansions.push({
      u,
      added,
      vars: { ...vars, 'cells scanned': scanned - before, 'open set': heap.length },
    });
  }
  return { path: null, expansions };
}
