import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, graphPanel, plural } from '../../../ui/scene-view/scene';
import { letters, parseEdgeList, ringPlaces } from './edge-list';

const CODE = [
  'repeat T times (T independent trials):',
  '  groups = every vertex on its own',
  '  while more than 2 groups are left:',
  '    pick a random edge (u, v) whose ends are in different groups',
  '    merge the groups of u and v; edges inside one group vanish',
  '  cut = number of edges between the last 2 groups; keep the smallest',
  'one trial finds a minimum cut with chance ≥ 2 / (n(n − 1))',
];

/** An edge with its multiplicity (A-B 2 = two parallel edges). */
export interface CutEdge {
  readonly a: string;
  readonly b: string;
  readonly m: number;
}

export interface Contraction {
  /** Index of the chosen edge. */
  readonly edge: number;
  /** Group names before the merge. */
  readonly keep: string;
  readonly gone: string;
  /** Edges inside the new group that vanish now. */
  readonly vanished: number;
  /** Group of every vertex after the merge. */
  readonly groupOf: ReadonlyMap<string, string>;
}

export interface Trial {
  readonly steps: readonly Contraction[];
  readonly groupOf: ReadonlyMap<string, string>;
  readonly cut: number;
}

/** Group names are their members, sorted: "ABD". */
const groupName = (groupOf: ReadonlyMap<string, string>, g: string): string =>
  [...groupOf]
    .filter(([, x]) => x === g)
    .map(([v]) => v)
    .join('');

/** The groups (as member strings) of a partition, sorted. */
export const groupsOf = (groupOf: ReadonlyMap<string, string>): string[] =>
  [...new Set(groupOf.values())].map((g) => groupName(groupOf, g)).sort();

/** Edges (counting multiplicity) whose ends lie in different groups. */
export const crossing = (edges: readonly CutEdge[], groupOf: ReadonlyMap<string, string>): number =>
  edges.reduce((s, e) => s + (groupOf.get(e.a) !== groupOf.get(e.b) ? e.m : 0), 0);

/** One run of Karger's contraction; the graph must be connected. */
export function kargerTrial(
  names: readonly string[],
  edges: readonly CutEdge[],
  rand: () => number,
): Trial {
  const groupOf = new Map(names.map((v) => [v, v]));
  const steps: Contraction[] = [];
  while (new Set(groupOf.values()).size > 2) {
    const alive = edges
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => groupOf.get(e.a) !== groupOf.get(e.b));
    const total = alive.reduce((s, { e }) => s + e.m, 0);
    let r = Math.floor(rand() * total);
    const pick = alive.find(({ e }) => (r -= e.m) < 0)!;
    const ga = groupOf.get(pick.e.a)!;
    const gb = groupOf.get(pick.e.b)!;
    const [keepG, goneG] = ga < gb ? [ga, gb] : [gb, ga];
    const keep = groupName(groupOf, keepG);
    const gone = groupName(groupOf, goneG);
    const inKeep = (x: string) => groupOf.get(x) === keepG;
    const inGone = (x: string) => groupOf.get(x) === goneG;
    const vanished = edges
      .filter((e) => (inKeep(e.a) && inGone(e.b)) || (inKeep(e.b) && inGone(e.a)))
      .reduce((s, e) => s + e.m, 0);
    for (const [v, g] of groupOf) if (g === goneG) groupOf.set(v, keepG);
    steps.push({ edge: pick.i, keep, gone, vanished, groupOf: new Map(groupOf) });
  }
  return { steps, groupOf, cut: crossing(edges, groupOf) };
}

/** The exact minimum cut, by trying every split of the vertices into two non-empty sides. */
export function exactMinCut(names: readonly string[], edges: readonly CutEdge[]): number {
  let best = Infinity;
  const n = names.length;
  for (let mask = 1; mask < 1 << (n - 1); mask++) {
    const side = new Map(names.map((v, i) => [v, i > 0 && mask & (1 << (i - 1)) ? 'B' : 'A']));
    best = Math.min(best, crossing(edges, side));
  }
  return best;
}

/** Reads the multigraph and checks that it is connected. */
export function readCutGraph(text: string | undefined): {
  names: readonly string[];
  edges: CutEdge[];
} {
  const list = parseEdgeList(text, {
    directed: false,
    example: 'A-B, B-C 2',
    numbers: [{ name: 'number of parallel edges', lo: 1, hi: 5, fallback: 1 }],
    maxEdges: 20,
    maxNodes: 10,
  });
  if (list.names.length < 3)
    throw new InputError('Use at least 3 vertices – with 2 there is only one way to cut.');
  const edges = list.edges.map((e) => ({ a: e.from, b: e.to, m: e.nums[0] }));
  const seen = new Set([list.names[0]]);
  const todo = [list.names[0]];
  while (todo.length) {
    const v = todo.pop()!;
    for (const e of edges)
      for (const [x, y] of [
        [e.a, e.b],
        [e.b, e.a],
      ])
        if (x === v && !seen.has(y)) {
          seen.add(y);
          todo.push(y);
        }
  }
  if (seen.size < list.names.length)
    throw new InputError(
      `The graph falls apart already (${list.names.filter((v) => !seen.has(v)).join(', ')} cannot be reached), so its minimum cut is 0. Connect all vertices.`,
    );
  return { names: list.names, edges };
}

export const MIN_CUT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'min-cut',
  legend: [
    { state: 'active', label: 'Edge picked at random' },
    { state: 'new', label: 'Group just merged' },
    { state: 'muted', label: 'Edge inside a group (vanished)' },
    { state: 'visited', label: 'Side 1 of the cut' },
    { state: 'frontier', label: 'Side 2 of the cut' },
    { state: 'swap', label: 'Edge in the cut' },
    { state: 'found', label: 'Best cut found' },
  ],
  fields: [
    {
      id: 'edges',
      label: 'Edges (A-B 2 = two parallel edges)',
      kind: 'text',
      default: 'A-B, A-C, B-C, B-D, C-D, A-D, E-F, E-G, F-G, F-H, G-H, E-H, D-E, C-F',
    },
    { id: 'trials', label: 'Trials T', kind: 'number', default: '8', min: 1, max: 30 },
    {
      id: 'seed',
      label: 'Seed for the coin flips',
      kind: 'number',
      default: '3',
      min: 1,
      max: 999,
    },
  ],
  examples: [
    {
      label: 'A ring: many minimum cuts',
      values: { edges: 'A-B, B-C, C-D, D-E, E-F, F-A', trials: '5' },
    },
    {
      label: 'One trial only: often wrong',
      values: { trials: '1', seed: '2' },
    },
    {
      label: 'Parallel edges',
      values: { edges: 'A-B 3, B-C 3, C-A 3, C-D, D-E 3, E-F 3, F-D 3', trials: '6' },
    },
  ],
  help: 'Every trial merges the ends of random edges until only two groups are left; the edges between them form a cut. A single trial is often wrong, but small cuts have few edges, so they are rarely picked for merging – repeat a few times and keep the best.',
  code: () => CODE,
  random: (rand, v) => {
    const n = randomInt(rand, 4, 8);
    const names = letters(n);
    const pairs = new Set<string>();
    for (let i = 1; i < n; i++) pairs.add(`${names[randomInt(rand, 0, i - 1)]}-${names[i]}`);
    for (let k = 0; k < n; k++) {
      const a = randomInt(rand, 0, n - 1);
      const b = randomInt(rand, 0, n - 1);
      if (a !== b && !pairs.has(`${names[b]}-${names[a]}`)) pairs.add(`${names[a]}-${names[b]}`);
    }
    return {
      ...v,
      edges: [...pairs].join(', '),
      trials: String(randomInt(rand, 3, 15)),
      seed: String(randomInt(rand, 1, 999)),
    };
  },
  run: (v) => {
    const { names, edges } = readCutGraph(v['edges']);
    const T = parseOneInt(v['trials'], 'the number of trials', 1, 30);
    const seed = parseOneInt(v['seed'], 'the seed', 1, 999);
    const n = names.length;
    const m = edges.reduce((s, e) => s + e.m, 0);
    const rand = seededRandom(seed);
    const places = ringPlaces(names);
    const detailed = T <= 3 ? T : 2;

    let groupOf: ReadonlyMap<string, string> = new Map(names.map((x) => [x, x]));
    let chosen = -1;
    let fresh = '';
    let final = false;
    let bestSides: ReadonlyMap<string, string> | null = null;
    let showBest = false;
    let trial = 0;
    let best = Infinity;
    let hits = 0;

    const t = new SceneTracer(() => {
      const shown = showBest && bestSides ? bestSides : groupOf;
      const sides = [...new Set(shown.values())].sort();
      const cutNow = final || showBest;
      const nodeState = (x: string): VisualState => {
        const g = shown.get(x)!;
        if (cutNow) return g === sides[0] ? 'visited' : 'frontier';
        return fresh && groupName(shown, g) === fresh ? 'new' : 'default';
      };
      const groups = groupsOf(shown);
      return {
        chips: [
          { label: 'trial', value: trial ? `${trial} / ${T}` : '–' },
          { label: 'groups', value: groups.length },
          { label: 'best cut', value: best === Infinity ? '–' : best },
        ],
        panels: [
          graphPanel(
            showBest ? 'best cut over all trials' : 'graph (badge = group)',
            names.map((x) => ({
              id: x,
              ...places.get(x)!,
              label: x,
              badge:
                [...shown.values()].filter((g) => g === shown.get(x)).length > 1
                  ? shown.get(x)
                  : undefined,
              state: nodeState(x),
            })),
            edges.map((e, i) => {
              const inside = shown.get(e.a) === shown.get(e.b);
              const state: VisualState =
                i === chosen
                  ? 'active'
                  : inside
                    ? 'muted'
                    : cutNow
                      ? showBest
                        ? 'found'
                        : 'swap'
                      : 'default';
              return {
                id: `e${i}`,
                from: e.a,
                to: e.b,
                label: e.m > 1 ? `×${e.m}` : undefined,
                state,
              };
            }),
          ),
          cellsPanel(
            'groups (super-vertices)',
            groups,
            Object.fromEntries(
              groups.map((g, i) => [
                i,
                cutNow ? (i === 0 ? 'visited' : 'frontier') : g === fresh ? 'new' : undefined,
              ]),
            ),
          ),
        ],
      };
    });

    const p = 2 / (n * (n - 1));
    t.snap(
      `Goal: find a minimum cut – the fewest edges whose removal splits the graph (${plural(n, 'vertex', 'vertices')}, ${plural(m, 'edge')}) into two parts. Karger's idea: merge the two ends of a random edge again and again until only two groups are left. A small cut has few edges, so it is unlikely to be merged away; ${plural(T, 'trial')} with different coin flips make a mistake unlikely.`,
      -1,
      { n, edges: m, trials: T },
    );

    for (trial = 1; trial <= T; trial++) {
      const run = kargerTrial(names, edges, rand);
      const show = trial <= detailed;
      if (show) {
        groupOf = new Map(names.map((x) => [x, x]));
        chosen = -1;
        fresh = '';
        final = false;
        t.snap(
          `Trial ${trial}: every vertex starts as its own group – ${n} groups. Each round merges two of them, so ${n - 2} merges leave 2 groups.`,
          1,
          { trial, groups: n },
        );
        let left = n;
        for (const s of run.steps) {
          const alive = edges
            .filter((e) => groupOf.get(e.a) !== groupOf.get(e.b))
            .reduce((sum, e) => sum + e.m, 0);
          chosen = s.edge;
          fresh = '';
          const e = edges[s.edge];
          t.snap(
            `Pick a random edge among the ${alive} that still join different groups: ${e.a}-${e.b}${e.m > 1 ? ` (it counts ${e.m}×, so it is ${e.m}× as likely)` : ''}. It joins group {${s.keep}} and group {${s.gone}}.`,
            3,
            { edge: `${e.a}-${e.b}`, 'edges left': alive, chance: `${e.m}/${alive}` },
          );
          groupOf = s.groupOf;
          left--;
          fresh = groupName(groupOf, groupOf.get(e.a)!);
          chosen = -1;
          t.snap(
            `Merge {${s.keep}} and {${s.gone}} into {${fresh}}. ${s.vanished ? `${plural(s.vanished, 'edge')} between them now lie${s.vanished === 1 ? 's' : ''} inside one group and vanish${s.vanished === 1 ? 'es' : ''}` : 'No edge vanishes'} – they can never be cut any more. ${left} groups left.`,
            4,
            { groups: left, vanished: s.vanished },
          );
        }
        fresh = '';
        final = true;
      }
      groupOf = run.groupOf;
      const [g1, g2] = groupsOf(run.groupOf);
      const better = run.cut < best;
      if (better) {
        best = run.cut;
        bestSides = run.groupOf;
      }
      chosen = -1;
      fresh = '';
      final = true;
      t.snap(
        `${show ? 'Two groups are left' : `Trial ${trial} (${n - 2} random merges, not shown one by one) ends`}: {${g1}} and {${g2}}. ${plural(run.cut, 'edge')} run between them, so this cut has size ${run.cut}. ${better ? (trial === 1 ? 'The best so far.' : `Smaller than before – the new best is ${best}.`) : `The best so far stays ${best}.`}`,
        5,
        { trial, cut: run.cut, best },
      );
      if (run.cut === best) hits++;
    }
    trial = T;
    final = false;
    showBest = true;
    const exact = exactMinCut(names, edges);
    const atBest = hits;
    const fail = Math.pow(1 - p, T);
    t.snap(
      `Why it works: a minimum cut with c edges survives a trial if none of its edges is ever merged. With k groups left every group still has at least c edges leaving it, so at least k·c/2 edges remain and the chance to hit a cut edge is at most 2/k. Multiplying the chances to survive gives at least 2 / (n(n − 1)) = 2 / (${n}·${n - 1}) = ${p.toFixed(3)} per trial, so all ${T} trials miss it with chance at most (1 − ${p.toFixed(3)})^${T} = ${fail.toFixed(3)}.`,
      6,
      { 'p per trial': p.toFixed(3), 'all fail ≤': fail.toFixed(3) },
    );
    const [s1, s2] = groupsOf(bestSides!);
    return t.finish(
      `Best cut after ${plural(T, 'trial')}: ${best} edges between {${s1}} and {${s2}}. ${best === exact ? `That is the true minimum – checked by trying all ${2 ** (n - 1) - 1} ways to split ${n} vertices in two.` : `The true minimum is ${exact} (checked by trying all ${2 ** (n - 1) - 1} splits): these trials were unlucky – run more of them.`} The best value came up in ${atBest} of ${T} trials. Each trial is O(n²); about n² ln n trials make failure very unlikely.`,
      5,
      { best, exact, trials: T, hits: atBest },
    );
  },
};
