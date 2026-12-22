import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { SceneTracer, matrixPanel, treePanel } from '../../../ui/scene-view/scene';
import { parseProcesses, processFields, randomProcesses } from './scheduler';
import { Timeline, fitTime } from './timeline';

interface Node {
  readonly pid: number;
  readonly red: boolean;
  readonly left: Node | null;
  readonly right: Node | null;
}

/**
 * Search tree of a sorted list with all levels full except the last. With the last, incomplete
 * level red and the rest black it fulfils every red-black rule.
 */
export function redBlack(sorted: readonly number[]): Node | null {
  const fullLevels = Math.floor(Math.log2(sorted.length + 1));
  const build = (lo: number, hi: number, depth: number): Node | null => {
    if (lo > hi) return null;
    const mid = (lo + hi) >> 1;
    return {
      pid: sorted[mid],
      red: depth >= fullLevels,
      left: build(lo, mid - 1, depth + 1),
      right: build(mid + 1, hi, depth + 1),
    };
  };
  return build(0, sorted.length - 1, 0);
}

const round = (x: number) => Math.round(x * 100) / 100;
const EPS = 1e-9;

const CODE = [
  'while processes are unfinished',
  '  new process: vruntime ← smallest vruntime so far',
  '  p ← leftmost node of the tree; remove it',
  '  slice ← round(period · weight[p] / sum of weights), at least 1',
  '  run p for slice (or until it is finished)',
  '  vruntime[p] ← vruntime[p] + time run / weight[p]',
  '  if p is unfinished: insert p into the tree',
  'return CPU shares',
];

export const FAIR_SCHEDULER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'fair-scheduler',
  legend: [
    { state: 'active', label: 'Running now' },
    { state: 'pivot', label: 'Has run' },
    { state: 'default', label: 'Waiting' },
    { state: 'compare', label: 'Leftmost: runs next' },
    { state: 'found', label: 'Finished' },
  ],
  help: 'A process with weight 2 should get twice as much CPU time as one with weight 1. The number under a node is its virtual run time. The tree is drawn freshly balanced at each step; a real red-black tree may have another shape, but the leftmost node is the same.',
  fields: [
    ...processFields('0, 0, 0, 6', '6, 10, 6, 5'),
    { id: 'weights', label: 'Weights', kind: 'text', default: '1, 2, 1, 1' },
    { id: 'period', label: 'Period', kind: 'number', default: '8', min: 1, max: 20 },
  ],
  examples: [
    {
      label: 'Equal weights',
      values: { arrivals: '0, 0, 0', bursts: '6, 6, 6', weights: '1, 1, 1', period: '6' },
    },
    {
      label: 'A late arrival',
      values: { arrivals: '0, 0, 10', bursts: '10, 10, 5', weights: '1, 1, 1', period: '4' },
    },
  ],
  code: () => CODE,
  random: (rand) => {
    const p = randomProcesses(rand);
    const n = p['arrivals'].split(',').length;
    return { ...p, weights: Array.from({ length: n }, () => randomInt(rand, 1, 4)).join(', ') };
  },
  run: (v) => {
    const procs = parseProcesses(v);
    const n = procs.length;
    const weights = parseInts(v['weights'], { what: 'weights', maxCount: 8, lo: 1, hi: 10 });
    if (weights.length !== n)
      throw new InputError(`Give one weight per process: ${n} expected, ${weights.length} found.`);
    const period = parseOneInt(v['period'], 'the period', 1, 20);

    const line = new Timeline(procs.map((p) => p.name));
    const left = procs.map((p) => p.burst);
    const vr: (number | null)[] = procs.map(() => null);
    const since = procs.map((p) => p.arrival);
    const done = procs.map(() => false);
    let coming = procs
      .map((_, i) => i)
      .sort((a, b) => procs[a].arrival - procs[b].arrival || a - b);
    let tree: number[] = [];
    let running: number | null = null;
    let chosen = -1;
    let floor = 0; // smallest virtual run time so far; never goes back
    let time = 0;
    const name = (i: number) => procs[i].name;
    const insert = (i: number) => {
      tree = [...tree, i].sort((a, b) =>
        Math.abs(vr[a]! - vr[b]!) < EPS ? a - b : vr[a]! - vr[b]!,
      );
    };
    const active = () => [...tree, ...(running === null ? [] : [running])];

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'time', value: time },
        {
          label: 'CPU',
          value: running === null ? (done.includes(false) ? 'free' : 'done') : name(running),
        },
      ],
      panels: [
        line.panel(
          time,
          (i) => i === running,
          (i) => done[i],
        ),
        treePanel(
          'red-black tree of waiting processes',
          redBlack(tree),
          (x) => [x.left, x.right],
          (x) => ({
            id: name(x.pid),
            label: name(x.pid),
            sub: `${round(vr[x.pid]!)}`,
            tint: x.red ? 'red' : 'black',
            state: x.pid === chosen ? 'compare' : 'default',
          }),
        ),
        matrixPanel(
          'processes',
          procs.map((p, i) => [
            weights[i],
            p.burst - left[i],
            left[i],
            vr[i] === null ? '–' : round(vr[i]!),
          ]),
          (r, c) =>
            done[r]
              ? 'found'
              : r === running
                ? 'active'
                : c === 3 && r === chosen
                  ? 'compare'
                  : undefined,
          {
            rows: procs.map((p) => p.name),
            cols: ['weight', 'ran', 'left', 'vruntime'],
            cellSize: 60,
          },
        ),
      ],
    }));
    const snap = (note: string, at: number) =>
      t.snap(note, at, {
        time,
        running: running === null ? '–' : name(running),
        'smallest vruntime': round(floor),
      });
    const admit = () => {
      for (const i of coming.filter((x) => procs[x].arrival <= time)) {
        const all = active().map((x) => vr[x]!);
        if (all.length) floor = Math.max(floor, Math.min(...all));
        vr[i] = floor;
        insert(i);
        snap(
          `${name(i)} arrived at ${procs[i].arrival}. It starts with the smallest virtual run time, ${round(floor)}: with 0 it would block the others until it had caught up.`,
          1,
        );
      }
      coming = coming.filter((x) => procs[x].arrival > time);
    };

    t.snap(
      'Goal: give every process its fair share of the CPU. Each one has a virtual run time that grows while it runs, more slowly for a high weight. The process with the smallest value has had too little so far and runs next.',
      -1,
      { processes: n, period },
    );
    admit();
    while (done.includes(false)) {
      if (!tree.length) {
        const from = time;
        time = procs[coming[0]].arrival;
        snap(`From ${from} to ${time} nobody is ready, so the CPU is idle.`, 0);
        admit();
      }
      chosen = tree[0];
      const p = chosen;
      snap(
        `${name(p)} is the leftmost node: its virtual run time ${round(vr[p]!)} is the smallest${tree.length > 1 && vr[tree[1]]! - vr[p]! < EPS ? ' (a tie, the lower number goes first)' : ''}.`,
        2,
      );
      const total = active().reduce((s, i) => s + weights[i], 0);
      const slice = Math.max(1, Math.round((period * weights[p]) / total));
      tree = tree.slice(1);
      chosen = -1;
      running = p;
      line.add(p, since[p], time, 'default');
      snap(
        `Slice of ${name(p)} = ${period} · ${weights[p]} / ${total} = ${round((period * weights[p]) / total)}, so it may run for ${slice}.`,
        3,
      );
      const dt = Math.min(slice, left[p]);
      line.add(p, time, time + dt);
      time += dt;
      left[p] -= dt;
      const before = vr[p]!;
      vr[p] = before + dt / weights[p];
      snap(
        `${name(p)} ran for ${dt}. Virtual run time = ${round(before)} + ${dt}/${weights[p]} = ${round(vr[p]!)}.`,
        5,
      );
      floor = Math.max(floor, Math.min(...active().map((i) => vr[i]!)));
      running = null;
      since[p] = time;
      if (left[p]) {
        insert(p);
        snap(`${name(p)} still needs ${left[p]} and goes back into the tree.`, 6);
      } else {
        done[p] = true;
        snap(`${name(p)} is finished and leaves the tree for good.`, 4);
      }
      admit();
    }
    const end = time;
    return fitTime(
      t.finish(
        `All finished at time ${end}. Picking the leftmost node and putting it back takes O(log n), even with thousands of processes. While several processes are waiting, their virtual run times stay close together: that is what "fair" means here.`,
        7,
        { time: end, runs: line.list().join(' · ') },
      ),
      end,
    );
  },
};
