import { GRAPH_PRESETS, GraphPreset } from '../../../data/mocks/graphs';
import { Attempt, Exercise, PracticeScenario } from '../../../layout/practice-page/practice';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { Scene, graphPanel } from '../../../ui/scene-view/scene';

type Task = 'bfs' | 'dfs' | 'dijkstra' | 'prim' | 'topological-sort';
const WEIGHTED: readonly Task[] = ['dijkstra', 'prim'];
const DEFAULTS: Readonly<Record<Task, string>> = {
  bfs: 'social',
  dfs: 'social',
  dijkstra: 'city',
  prim: 'mesh',
  'topological-sort': 'dag',
};
const RULE: Readonly<Record<Task, string>> = {
  bfs: 'BFS finishes the neighbours of the vertex that was visited first before going further.',
  dfs: 'DFS goes on from the vertex visited last, and only steps back when it has no new neighbour.',
  dijkstra: 'Dijkstra always takes the vertex with the smallest total distance from the start.',
  prim: 'Prim always takes the cheapest edge that leaves the tree.',
  'topological-sort': 'A vertex may come next only if nothing that points to it is still missing.',
};

/** Order the vertices the way an algorithm would; every order the algorithm allows is accepted. */
export class GraphOrderExercise implements Exercise {
  private readonly order: string[] = [];
  private readonly dist = new Map<string, number>();

  constructor(
    private readonly task: Task,
    private readonly g: GraphPreset,
    private readonly start: string,
  ) {
    if (task !== 'topological-sort') {
      this.order.push(start);
      this.dist.set(start, 0);
    }
  }

  private links(v: string): { to: string; w: number }[] {
    return this.g.edges.flatMap((e) => [
      ...(e.from === v ? [{ to: e.to, w: e.w ?? 1 }] : []),
      ...(!this.g.directed && e.to === v ? [{ to: e.from, w: e.w ?? 1 }] : []),
    ]);
  }

  /** Candidates with their cost (distance or edge weight) where that matters. */
  private reachable(): Map<string, number> {
    const out = new Map<string, number>();
    for (const u of this.order)
      for (const { to, w } of this.links(u)) {
        if (this.order.includes(to)) continue;
        const cost = this.task === 'dijkstra' ? this.dist.get(u)! + w : w;
        out.set(to, Math.min(cost, out.get(to) ?? Infinity));
      }
    return out;
  }

  /** Every vertex the algorithm could take now. */
  allowed(): string[] {
    const fresh = (v: string) =>
      this.links(v)
        .map((l) => l.to)
        .filter((x) => !this.order.includes(x));
    switch (this.task) {
      case 'bfs':
        return fresh(this.order.find((v) => fresh(v).length) ?? '');
      case 'dfs':
        return fresh([...this.order].reverse().find((v) => fresh(v).length) ?? '');
      case 'topological-sort':
        return this.g.nodes
          .map((n) => n.id)
          .filter(
            (v) =>
              !this.order.includes(v) &&
              this.g.edges.every((e) => e.to !== v || this.order.includes(e.from)),
          );
      default: {
        const all = this.reachable();
        const best = Math.min(...all.values());
        return [...all].filter(([, c]) => c === best).map(([v]) => v);
      }
    }
  }

  question(): string | null {
    if (!this.allowed().length) return null;
    const last = this.order[this.order.length - 1];
    if (this.task === 'topological-sort')
      return this.order.length
        ? `${last} is placed. Which vertex can come next?`
        : 'Which vertex can come first?';
    return this.order.length === 1
      ? `Start at ${last}. Which vertex is ${this.task === 'prim' ? 'added to the tree' : 'visited'} next?`
      : `So far: ${this.order.join(', ')}. Which vertex is next?`;
  }

  solution(): string {
    return [...this.allowed()].sort()[0];
  }

  answer(given: string): Attempt {
    const v = given.toUpperCase();
    const ok = this.allowed();
    if (!ok.includes(v)) return { right: false, note: this.nudge(v) };
    const costs = this.reachable();
    if (this.task === 'dijkstra') this.dist.set(v, costs.get(v)!);
    this.order.push(v);
    const others = ok.filter((x) => x !== v);
    const choice = others.length ? ` (${others.join(', ')} would have been fine too.)` : '';
    return {
      right: true,
      note: `Right, ${v}. ${
        this.task === 'dijkstra'
          ? `Its distance ${costs.get(v)} is the smallest of all vertices that are still open.`
          : this.task === 'prim'
            ? `The edge to ${v} costs ${costs.get(v)}, the cheapest way out of the tree.`
            : RULE[this.task]
      }${choice}`,
    };
  }

  private nudge(v: string): string {
    if (!this.g.nodes.some((n) => n.id === v)) return `There is no vertex ${v}.`;
    if (this.order.includes(v)) return `${v} is already in the list.`;
    if (this.task === 'topological-sort') {
      const missing = this.g.edges.filter((e) => e.to === v && !this.order.includes(e.from));
      return `Not yet: ${missing.map((e) => e.from).join(' and ')} must come before ${v}.`;
    }
    const costs = this.reachable();
    if (!costs.has(v)) return `${v} is not connected to anything visited so far.`;
    if (this.task === 'dijkstra')
      return `${v} would be ${costs.get(v)} away from ${this.start}, but another vertex is closer.`;
    if (this.task === 'prim')
      return `The edge to ${v} costs ${costs.get(v)}. There is a cheaper one.`;
    return `Not yet. ${RULE[this.task]}`;
  }

  summary(): string {
    const left = this.g.nodes.length - this.order.length;
    return `Finished: ${this.order.join(' → ')}.${left ? ` ${left} cannot be reached.` : ''}`;
  }

  view(): Scene {
    const last = this.order[this.order.length - 1];
    return {
      chips: [{ label: 'order', value: this.order.join(' ') || '–' }],
      panels: [
        graphPanel(
          'click the next vertex',
          this.g.nodes.map((n) => {
            const at = this.order.indexOf(n.id);
            const d = this.task === 'dijkstra' ? this.dist.get(n.id) : undefined;
            return {
              ...n,
              label: n.id,
              badge: at >= 0 ? String(at + 1) : undefined,
              sub: d === undefined ? undefined : `d=${d}`,
              state: at < 0 ? 'default' : n.id === last ? 'active' : 'visited',
            };
          }),
          this.g.edges.map((e, i) => ({
            id: `e${i}`,
            from: e.from,
            to: e.to,
            directed: this.g.directed,
            label: WEIGHTED.includes(this.task) ? String(e.w ?? 1) : undefined,
          })),
        ),
      ],
    };
  }
}

export const GRAPH_PRACTICE: PracticeScenario = {
  kind: 'practice',
  topicId: 'graph-practice',
  answerBy: 'click',
  legend: [
    { state: 'active', label: 'Last one' },
    { state: 'visited', label: 'Already in order' },
    { state: 'default', label: 'Still open' },
  ],
  fields: [
    {
      id: 'task',
      label: 'You are…',
      kind: 'choice',
      default: 'bfs',
      options: [
        { id: 'bfs', label: 'BFS' },
        { id: 'dfs', label: 'DFS' },
        { id: 'dijkstra', label: 'Dijkstra' },
        { id: 'prim', label: 'Prim' },
        { id: 'topological-sort', label: 'Topological sort' },
      ],
    },
    {
      id: 'graph',
      label: 'Graph',
      kind: 'select',
      default: 'auto',
      options: [
        { id: 'auto', label: 'A fitting one' },
        ...GRAPH_PRESETS.filter((p) =>
          ['social', 'city', 'mesh', 'dag', 'house'].includes(p.id),
        ).map((p) => ({ id: p.id, label: p.name })),
      ],
    },
    { id: 'start', label: 'Start vertex', kind: 'text', default: 'A' },
  ],
  help: 'When several vertices are equally good, any of them counts as right. Nothing is scored or saved.',
  random: (rand, v) => {
    const g = pickGraph(v['task'] as Task, v['graph']);
    return { start: g.nodes[randomInt(rand, 0, g.nodes.length - 1)].id };
  },
  create: (v) => {
    const task = v['task'] as Task;
    const g = pickGraph(task, v['graph']);
    const start = (v['start'] ?? '').trim().toUpperCase();
    if (!g.nodes.some((n) => n.id === start))
      throw new InputError(`Choose a start vertex from ${g.nodes.map((n) => n.id).join(', ')}.`);
    if (task === 'topological-sort' && !g.directed)
      throw new InputError('Topological sort needs arrows – choose "Course prerequisites".');
    if (task === 'prim' && g.directed)
      throw new InputError('A spanning tree needs two-way edges – choose another graph.');
    return new GraphOrderExercise(task, g, start);
  },
};

const pickGraph = (task: Task, id: string): GraphPreset =>
  GRAPH_PRESETS.find((p) => p.id === (id === 'auto' ? DEFAULTS[task] : id)) ?? GRAPH_PRESETS[0];
