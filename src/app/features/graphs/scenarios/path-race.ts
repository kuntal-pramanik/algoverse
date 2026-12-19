import { compareScenario } from '../../../layout/scenario-page/compare';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { matrixPanel } from '../../../ui/scene-view/scene';
import { GridSpec, PATH_ALGORITHMS, PathAlgorithmId, WALL, WEIGHT } from '../models/pathfinding';
import { PathfindingEngine } from '../services/pathfinding-engine';

const ROWS = 11;
const COLS = 19;
const engine = new PathfindingEngine();
const MARKS: Readonly<Record<string, VisualState>> = {
  f: 'frontier',
  v: 'visited',
  b: 'compare',
  c: 'active',
  p: 'path',
};

export function raceGrid(layout: string, seed: number): GridSpec {
  const base = engine.starter(ROWS, COLS);
  if (layout === 'maze') return engine.maze(ROWS, COLS, seed);
  const empty = { ...base, cells: base.cells.map(() => 0) };
  if (layout === 'open') return empty;
  return layout === 'random' ? engine.scatter(empty, seed, 0.25) : base;
}

export const PATH_RACE = compareScenario({
  topicId: 'path-race',
  goal: 'get from the start to the end of the same grid while exploring as few cells as possible.',
  options: PATH_ALGORITHMS,
  initial: ['dijkstra', 'astar'],
  legend: [
    { state: 'found', label: 'Start' },
    { state: 'pivot', label: 'End' },
    { state: 'visited', label: 'Explored' },
    { state: 'compare', label: 'Explored from the end' },
    { state: 'frontier', label: 'Waiting' },
    { state: 'path', label: 'Path' },
  ],
  fields: [
    {
      id: 'layout',
      label: 'Grid',
      kind: 'select',
      default: 'walls',
      options: [
        { id: 'walls', label: 'Two walls' },
        { id: 'open', label: 'Open field' },
        { id: 'maze', label: 'Maze' },
        { id: 'random', label: 'Random walls' },
      ],
    },
    { id: 'seed', label: 'Variant', kind: 'number', default: '7', min: 1, max: 9999 },
  ],
  help: 'The variant changes the maze and the random walls. A "5" is a slow cell: Dijkstra and A* avoid it, the others ignore its cost.',
  random: (rand) => ({ seed: String(randomInt(rand, 1, 9999)) }),
  run: (id, v) => {
    const spec = raceGrid(v['layout'], parseOneInt(v['seed'], 'the variant', 1, 9999));
    const frames = engine.generate(id as PathAlgorithmId, spec);
    const last = frames[frames.length - 1].state;
    return {
      frames: frames.map((f) => ({
        ...f,
        state: {
          chips: [
            { label: 'explored', value: f.state.visited },
            { label: 'path', value: f.state.pathLength || '–' },
          ],
          panels: [
            matrixPanel(
              'grid',
              Array.from({ length: ROWS }, (_, r) =>
                Array.from({ length: COLS }, (__, c) => {
                  const i = r * COLS + c;
                  return i === spec.start
                    ? '▶'
                    : i === spec.end
                      ? '★'
                      : spec.cells[i] === WEIGHT
                        ? '5'
                        : '';
                }),
              ),
              (r, c) => {
                const i = r * COLS + c;
                if (i === spec.start) return 'found';
                if (i === spec.end) return 'pivot';
                return spec.cells[i] === WALL ? 'wall' : MARKS[f.state.marks[i]];
              },
              { cellSize: 20 },
            ),
          ],
        },
      })),
      costs: [
        { label: 'explored', value: last.visited },
        { label: 'path length', value: last.pathLength },
        { label: 'path cost', value: last.cost },
      ],
    };
  },
});
