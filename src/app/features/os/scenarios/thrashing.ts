import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { Frame } from '../../../shared/player/frame';
import { Scene, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { countFaults, parseRefs, refsField } from './paging';

const PROGRAMS = 6;
/** Time units one page fault keeps the disk busy; a normal request takes 1. */
const DISK = 5;

/** The largest share of time the CPU can work when `programs` programs run together. */
export function cpuUse(programs: number, refs: number, faults: number): number {
  const cpu = programs * refs;
  const disk = programs * faults * DISK;
  const alone = refs + faults * DISK;
  return Math.round((100 * cpu) / Math.max(cpu, disk, alone));
}

export const THRASHING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'thrashing',
  legend: [
    { state: 'active', label: 'Current request' },
    { state: 'frontier', label: 'In the window' },
    { state: 'found', label: 'Working set / busy CPU' },
    { state: 'removed', label: 'Thrashing' },
  ],
  help: `In "More programs" every program makes the same requests, and memory is shared equally with LRU replacement. A request takes 1 unit, a page fault ${DISK}, and there is one disk. The percentage is the best that is possible.`,
  fields: [
    {
      id: 'view',
      label: 'Show',
      kind: 'choice',
      default: 'load',
      options: [
        { id: 'load', label: 'More programs' },
        { id: 'window', label: 'Working set' },
      ],
    },
    refsField('1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4'),
    {
      id: 'memory',
      label: 'Frames of memory',
      kind: 'number',
      default: '12',
      min: PROGRAMS,
      max: 24,
    },
    { id: 'window', label: 'Window (requests)', kind: 'number', default: '4', min: 1, max: 10 },
  ],
  examples: [
    {
      label: 'A program changes its work',
      values: { view: 'window', refs: '1, 2, 1, 2, 1, 2, 1, 2, 5, 6, 7, 8, 5, 6, 7, 8, 5, 6' },
    },
    { label: 'Twice the memory', values: { memory: '24' } },
  ],
  code: (v) =>
    v['view'] === 'window'
      ? [
          'for each request number t',
          '  window ← the last Δ requests up to t',
          '  working set ← different pages in the window',
          'a program needs about |working set| frames',
        ]
      : [
          'for n = 1, 2, 3, … programs',
          '  frames per program ← ⌊memory / n⌋',
          '  count the page faults of one program',
          '  CPU use ← n · requests / max(CPU work, disk work, one program alone)',
          'stop adding programs when the CPU use falls',
        ],
  random: (rand) => {
    const size = randomInt(rand, 2, 5);
    const base = randomInt(rand, 1, 4);
    return {
      refs: Array.from({ length: 18 }, (_, i) =>
        i < 9 ? base + (i % size) : base + 5 + randomInt(rand, 0, 2),
      ).join(', '),
    };
  },
  run: (v) => {
    const refs = parseRefs(v['refs']);
    const memory = parseOneInt(v['memory'], 'the memory size', PROGRAMS, 24);
    const delta = parseOneInt(v['window'], 'the window', 1, 10);
    return v['view'] === 'window' ? windows(refs, delta) : load(refs, memory);
  },
};

function windows(refs: readonly number[], delta: number): Frame<Scene>[] {
  let now = -1;
  const sets = refs.map((_, t) => [...new Set(refs.slice(Math.max(0, t - delta + 1), t + 1))]);
  const t = new SceneTracer(() => ({
    chips: [{ label: 'working set size', value: now < 0 ? '–' : sets[now].length }],
    panels: [
      {
        kind: 'cells',
        label: 'page requests',
        size: 36,
        cells: refs.map((p, i) => ({
          id: i,
          value: p,
          state: i === now ? 'active' : i < now && i > now - delta ? 'frontier' : 'default',
        })),
      },
      {
        kind: 'cells',
        label: 'working set',
        cells: (sets[now] ?? []).map((p) => ({ id: p, value: p, state: 'found', caption: 'page' })),
      },
      {
        kind: 'bars',
        label: 'size of the working set over time',
        height: 130,
        max: Math.max(...sets.map((s) => s.length)),
        bars: sets.slice(0, now + 1).map((s, i) => ({
          id: i,
          value: s.length,
          caption: `${i}`,
          state: i === now ? 'active' : 'default',
        })),
      },
    ],
  }));
  t.snap(
    `Goal: find out how much memory a program needs right now. Programs use only a few pages at a time. The working set holds the different pages of the last ${plural(delta, 'request')}.`,
    -1,
    { window: delta },
  );
  refs.forEach((page, i) => {
    now = i;
    const size = sets[i].length;
    const before = i ? sets[i - 1].length : 0;
    t.snap(
      `Request ${i} asks for page ${page}. The window contains {${sets[i].join(', ')}}: ${plural(size, 'page')}. ${size > before ? 'The program needs more memory now.' : size < before ? 'It needs less than before.' : 'The need stays the same.'}`,
      2,
      { t: i, page, size },
    );
  });
  const peak = Math.max(...sets.map((s) => s.length));
  return t.finish(
    `The working set had at most ${plural(peak, 'page')}. Give the program that many frames and it runs with few faults. If the working sets of all programs together are larger than the memory, pause a program instead of letting all of them fight for frames.`,
    3,
    { peak },
  );
}

function load(refs: readonly number[], memory: number): Frame<Scene>[] {
  const rows = Array.from({ length: PROGRAMS }, (_, i) => {
    const n = i + 1;
    const frames = Math.floor(memory / n);
    const faults = countFaults(refs, frames, 'lru');
    return { n, frames, faults, use: cpuUse(n, refs.length, faults) };
  });
  const best = rows.reduce((a, b) => (b.use > a.use ? b : a));
  const falls = (i: number) => i > 0 && rows[i].use < rows[i - 1].use;
  let [shown, counted] = [0, 0];
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'memory', value: `${memory} frames` },
      { label: 'pages per program', value: new Set(refs).size },
    ],
    panels: [
      {
        kind: 'bars',
        label: 'page faults of one program',
        height: 130,
        max: refs.length,
        bars: rows
          .slice(0, counted)
          .map((r) => ({ id: r.n, value: r.faults, caption: `n=${r.n}` })),
      },
      {
        kind: 'bars',
        label: 'CPU use in % (at best)',
        height: 150,
        max: 100,
        bars: rows.slice(0, shown).map((r, i) => ({
          id: r.n,
          value: r.use,
          caption: `n=${r.n}`,
          state: falls(i) || (i > 0 && r.use < best.use && r.n > best.n) ? 'removed' : 'found',
        })),
      },
    ],
  }));
  t.snap(
    'Goal: keep the CPU busy by running several programs at once: while one waits for the disk, another can work. But they share one memory. What happens when there are too many?',
    -1,
    { memory },
  );
  rows.forEach((r, i) => {
    counted = r.n;
    const { n, frames, faults, use } = r;
    t.snap(
      `${plural(n, 'program')}: each gets ⌊${memory} / ${n}⌋ = ${plural(frames, 'frame')} and has ${plural(faults, 'page fault')} in ${plural(refs.length, 'request')}.`,
      2,
      { programs: n, frames, faults },
    );
    shown = r.n;
    const [cpu, disk] = [n * refs.length, n * faults * DISK];
    t.snap(
      `CPU work ${n} · ${refs.length} = ${cpu}, disk work ${n} · ${faults} · ${DISK} = ${disk}. So the CPU is busy for at most ${use} % of the time. ${
        falls(i)
          ? 'It falls: the programs take frames away from each other and mostly wait for the disk. This is thrashing.'
          : disk > cpu
            ? 'The disk is the bottleneck.'
            : 'The CPU is used well.'
      }`,
      falls(i) ? 4 : 3,
      { programs: n, 'CPU use': use },
    );
  });
  const last = rows[PROGRAMS - 1];
  return t.finish(
    `The CPU use is best with ${plural(best.n, 'program')} (${best.use} %)${last.use < best.use ? ` and drops to ${last.use} % with ${PROGRAMS}` : ' and does not drop here, because the pages of every program fit'}. A system that answers a low CPU use by starting even more programs makes it worse. The cure is fewer programs or more memory.`,
    4,
    { best: best.n, use: rows.map((r) => r.use).join(', ') },
  );
}
