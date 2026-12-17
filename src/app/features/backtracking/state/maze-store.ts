import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { MAZE_PRESETS } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { seededRandom } from '../../../shared/random/seeded-random';
import { GridSearchState } from '../models/backtracking';
import { PuzzleEngine } from '../services/puzzle-engine';

export type MazePresetId = keyof typeof MAZE_PRESETS;
export const MAZE_MIN = 4;
export const MAZE_MAX = 8;

const copy = (m: readonly (readonly number[])[]): number[][] => m.map((r) => [...r]);

/** Page-scoped state for Rat in a Maze. */
@Injectable()
export class MazeStore {
  private readonly engine = inject(PuzzleEngine);
  readonly player = new StepPlayer<GridSearchState>();
  private readonly _maze = signal<number[][]>(copy(MAZE_PRESETS.classic));
  readonly maze = this._maze.asReadonly();
  /** Maze as text: one group of digits per row (1 = open, 0 = wall). */
  readonly text = computed(() =>
    this._maze()
      .map((r) => r.join(''))
      .join(','),
  );
  readonly size = computed(() => this._maze().length);
  readonly view = computed<GridSearchState | undefined>(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  preset(id: MazePresetId): void {
    this._maze.set(copy(MAZE_PRESETS[id]));
    this.rebuild(true);
  }

  /** Loads a maze written like {@link text}; false when it is not a valid one. */
  load(text: string): boolean {
    const rows = text.split(',');
    const n = rows.length;
    if (n < MAZE_MIN || n > MAZE_MAX) return false;
    if (rows.some((r) => r.length !== n || !/^[01]+$/.test(r))) return false;
    const m = rows.map((r) => [...r].map(Number));
    if (!m[0][0] || !m[n - 1][n - 1]) return false;
    this._maze.set(m);
    this.rebuild(true);
    return true;
  }

  /** Flips a cell between wall and open (start and exit stay open). */
  toggle(r: number, c: number): void {
    const m = this._maze();
    if ((r === 0 && c === 0) || (r === m.length - 1 && c === m[0].length - 1)) return;
    this._maze.set(m.map((row, i) => row.map((v, j) => (i === r && j === c ? 1 - v : v))));
    this.rebuild(false);
  }

  /** Random maze of size n (about 30% walls). Returns an error message or null. */
  random(nRaw: number | string, seed: number): string | null {
    const n = Number(nRaw);
    if (!Number.isInteger(n) || n < MAZE_MIN || n > MAZE_MAX)
      return `Maze size must be a whole number from ${MAZE_MIN} to ${MAZE_MAX}.`;
    const rand = seededRandom(seed);
    const m = Array.from({ length: n }, () =>
      Array.from({ length: n }, () => (rand() < 0.3 ? 0 : 1)),
    );
    m[0][0] = 1;
    m[n - 1][n - 1] = 1;
    this._maze.set(m);
    this.rebuild(true);
    return null;
  }

  run(): void {
    this.rebuild(true);
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.ratMaze(this._maze()), autoplay);
  }
}
