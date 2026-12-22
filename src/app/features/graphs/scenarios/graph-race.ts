import { GRAPH_PRESETS } from '../../../data/mocks/graphs';
import { compareScenario } from '../../../layout/scenario-page/compare';
import { randomInt } from '../../../shared/random/seeded-random';
import { graphPanel } from '../../../ui/scene-view/scene';
import { GraphAlgorithmId } from '../models/graph';
import { GraphEngine, edgeId } from '../services/graph-engine';

const engine = new GraphEngine();
const GRAPHS = GRAPH_PRESETS.filter((p) => p.id === 'city' || p.id === 'mesh');

export const GRAPH_RACE = compareScenario({
  topicId: 'graph-race',
  goal: 'watch two graph algorithms treat the same road map differently.',
  options: [
    { id: 'prim', label: 'Prim' },
    { id: 'kruskal', label: 'Kruskal' },
    { id: 'dijkstra', label: 'Dijkstra' },
    { id: 'bellman-ford', label: 'Bellman-Ford' },
    { id: 'bfs', label: 'BFS' },
    { id: 'dfs', label: 'DFS' },
  ],
  initial: ['prim', 'kruskal'],
  legend: [
    { state: 'active', label: 'Current vertex' },
    { state: 'frontier', label: 'Waiting' },
    { state: 'visited', label: 'Done' },
    { state: 'compare', label: 'Being examined' },
    { state: 'path', label: 'Tree edge' },
  ],
  fields: [
    {
      id: 'graph',
      label: 'Graph',
      kind: 'select',
      default: 'city',
      options: GRAPHS.map((g) => ({ id: g.id, label: g.name })),
    },
    {
      id: 'start',
      label: 'Start vertex',
      kind: 'select',
      default: 'A',
      options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((id) => ({ id, label: id })),
    },
  ],
  help: 'Good pairs: Prim vs Kruskal (same tree, different order), Dijkstra vs Bellman-Ford (same distances, different work), BFS vs DFS (wide vs deep).',
  examples: [
    { label: 'Dijkstra vs Bellman-Ford', values: { left: 'dijkstra', right: 'bellman-ford' } },
    { label: 'BFS vs DFS', values: { left: 'bfs', right: 'dfs' } },
  ],
  random: (rand) => ({
    graph: GRAPHS[randomInt(rand, 0, GRAPHS.length - 1)].id,
    start: 'ABCDEFGH'[randomInt(rand, 0, 7)],
  }),
  run: (id, v) => {
    const g = GRAPHS.find((x) => x.id === v['graph']) ?? GRAPHS[0];
    const frames = engine.generate(id as GraphAlgorithmId, g, v['start']);
    return {
      frames: frames.map((f) => ({
        ...f,
        state: {
          panels: [
            graphPanel(
              f.state.structure.label || 'graph',
              g.nodes.map((n) => ({
                ...n,
                label: n.id,
                sub: f.state.subs[n.id],
                state: f.state.nodes[n.id] ?? 'default',
              })),
              g.edges.map((e, i) => ({
                id: edgeId(i),
                from: e.from,
                to: e.to,
                label: String(e.w ?? 1),
                state: f.state.edges[edgeId(i)] ?? 'default',
              })),
            ),
            {
              kind: 'cells' as const,
              label: 'waiting',
              size: 36,
              cells: f.state.structure.items.map((x) => ({ ...x, caption: x.caption ?? '' })),
            },
          ],
        },
      })),
      costs: [{ label: 'steps', value: frames.length - 1 }],
    };
  },
});
