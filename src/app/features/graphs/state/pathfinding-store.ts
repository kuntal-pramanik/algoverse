import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { freshSeed } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';
import {
  EMPTY,
  GridSpec,
  PATH_ALGORITHMS,
  PaintTool,
  PathAlgorithmId,
  PathState,
  WALL,
  WEIGHT,
} from '../models/pathfinding';
import { decodeGrid, encodeCells } from '../services/grid-codec';
import { PathfindingEngine } from '../services/pathfinding-engine';

export const GRID_ROWS = 17;
export const GRID_COLS = 35;

const MARK_STATE: Record<string, VisualState> = {
  '.': 'default',
  f: 'frontier',
  v: 'visited',
  b: 'compare',
  c: 'active',
  p: 'path',
};

/** Page-scoped state for the grid pathfinding playground. */
@Injectable()
export class PathfindingStore {
  private readonly engine = inject(PathfindingEngine);

  readonly player = new StepPlayer<PathState>();

  private readonly _algorithm = signal<PathAlgorithmId>('astar');
  private readonly _tool = signal<PaintTool>('wall');
  private readonly _grid = signal<GridSpec>(this.engine.starter(GRID_ROWS, GRID_COLS));

  readonly algorithm = this._algorithm.asReadonly();
  readonly tool = this._tool.asReadonly();
  readonly grid = this._grid.asReadonly();
  readonly info = computed(() => this.engine.info(this._algorithm()));
  readonly stats = computed(() => this.player.current()?.state);

  /** Query parameters that recreate the grid and algorithm. */
  readonly share = computed(() => {
    const g = this._grid();
    return { algo: this._algorithm(), grid: encodeCells(g.cells), start: g.start, end: g.end };
  });

  /** Grid + current frame merged into renderable cells. */
  readonly rows = computed<MatrixCell[][]>(() => {
    const g = this._grid();
    const marks = this.player.current()?.state.marks;
    const rows: MatrixCell[][] = [];
    for (let r = 0; r < g.rows; r++) {
      const row: MatrixCell[] = [];
      for (let c = 0; c < g.cols; c++) {
        const i = r * g.cols + c;
        if (i === g.start) row.push({ value: '▶', state: 'found' });
        else if (i === g.end) row.push({ value: '★', state: 'pivot' });
        else if (g.cells[i] === WALL) row.push({ value: '', state: 'wall' });
        else
          row.push({
            value: g.cells[i] === WEIGHT ? '5' : '',
            state: MARK_STATE[marks?.[i] ?? '.'],
          });
      }
      rows.push(row);
    }
    return rows;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.player.setSpeed(4);
    this.rebuild(true);
  }

  selectAlgorithm(id: PathAlgorithmId): void {
    if (id === this._algorithm()) return;
    this._algorithm.set(id);
    this.rebuild(true);
  }

  /** Applies the parameters of a shared link; invalid ones are ignored. */
  restore(params: Readonly<Record<string, string | undefined>>): void {
    const algo = PATH_ALGORITHMS.find((a) => a.id === params['algo']);
    if (algo) this._algorithm.set(algo.id);
    const g = this._grid();
    const grid = decodeGrid(
      g.rows,
      g.cols,
      params['grid'] ?? '',
      Number(params['start']),
      Number(params['end']),
    );
    if (grid) this._grid.set(grid);
    this.rebuild(true);
  }

  setTool(tool: PaintTool): void {
    this._tool.set(tool);
  }

  /** Applies the active tool to a cell (called on press and while dragging). */
  paint(row: number, col: number): void {
    const g = this._grid();
    if (row < 0 || col < 0 || row >= g.rows || col >= g.cols) return;
    const i = row * g.cols + col;
    const tool = this._tool();
    if (tool === 'start' || tool === 'end') {
      if (g.cells[i] === WALL || i === g.start || i === g.end) return;
      this._grid.set({ ...g, [tool]: i });
      this.clearPath();
      return;
    }
    if (i === g.start || i === g.end) return;
    const kind = tool === 'wall' ? WALL : tool === 'weight' ? WEIGHT : EMPTY;
    if (g.cells[i] === kind) return;
    const cells = [...g.cells];
    cells[i] = kind;
    this._grid.set({ ...g, cells });
    this.clearPath();
  }

  maze(): void {
    this._grid.set(this.engine.maze(GRID_ROWS, GRID_COLS, freshSeed()));
    this.clearPath();
  }

  scatter(): void {
    const g = this._grid();
    this._grid.set(this.engine.scatter({ ...g, cells: g.cells.map(() => EMPTY) }, freshSeed()));
    this.clearPath();
  }

  clearWalls(): void {
    const g = this._grid();
    this._grid.set({ ...g, cells: g.cells.map(() => EMPTY) });
    this.clearPath();
  }

  reset(): void {
    this._grid.set(this.engine.starter(GRID_ROWS, GRID_COLS));
    this.clearPath();
  }

  clearPath(): void {
    this.player.load([]);
  }

  run(): void {
    this.rebuild(true);
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.generate(this._algorithm(), this._grid()), autoplay);
  }
}
