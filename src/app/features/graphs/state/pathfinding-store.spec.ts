import { TestBed } from '@angular/core/testing';
import { WALL, WEIGHT } from '../models/pathfinding';
import { GRID_COLS, GRID_ROWS, PathfindingStore } from './pathfinding-store';

describe('PathfindingStore', () => {
  let store: PathfindingStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [PathfindingStore] });
    store = TestBed.inject(PathfindingStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with A* on the starter grid and plays', () => {
    expect(store.algorithm()).toBe('astar');
    expect(store.rows().length).toBe(GRID_ROWS);
    expect(store.rows()[0].length).toBe(GRID_COLS);
    expect(store.player.total()).toBeGreaterThan(3);
    store.player.last();
    expect(store.stats()?.found).toBe(true);
  });

  it('paints walls, weights and moves start/end, clearing the run', () => {
    store.paint(0, 0);
    expect(store.grid().cells[0]).toBe(WALL);
    expect(store.player.total()).toBe(0);
    store.setTool('weight');
    store.paint(0, 1);
    expect(store.grid().cells[1]).toBe(WEIGHT);
    store.setTool('start');
    store.paint(0, 0); // wall – ignored
    store.paint(1, 1);
    expect(store.grid().start).toBe(GRID_COLS + 1);
    store.setTool('erase');
    store.paint(0, 0);
    expect(store.grid().cells[0]).toBe(0);
  });

  it('generates mazes and runs again', () => {
    store.maze();
    expect(store.grid().cells.filter((c) => c === WALL).length).toBeGreaterThan(100);
    store.selectAlgorithm('bfs');
    store.player.last();
    expect(store.stats()?.found).toBe(true);
    store.clearWalls();
    expect(store.grid().cells.every((c) => c !== WALL)).toBe(true);
  });
});
