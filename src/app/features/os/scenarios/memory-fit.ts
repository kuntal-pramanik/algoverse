import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';
import { SpaceOp, parseSpaceOps, randomSpaceOps } from './space-ops';

type Fit = 'first' | 'best' | 'worst';
const FITS: readonly { readonly id: Fit; readonly label: string }[] = [
  { id: 'first', label: 'First fit' },
  { id: 'best', label: 'Best fit' },
  { id: 'worst', label: 'Worst fit' },
];
interface Block {
  readonly name: string;
  readonly from: number;
  readonly size: number;
}
interface Hole {
  readonly from: number;
  readonly size: number;
}

const CODE: Record<Fit, readonly string[]> = {
  first: [
    'take(name, size):',
    '  for each hole from left to right',
    '    if hole is large enough: choose it and stop',
    '  if nothing was found: fail',
    '  cut size off the hole; the rest stays a hole',
    'free(name): the block becomes a hole; join it with its neighbours',
  ],
  best: [
    'take(name, size):',
    '  for each hole from left to right',
    '    if large enough and smaller than best: best ← hole',
    '  if nothing was found: fail',
    '  cut size off the hole; the rest stays a hole',
    'free(name): the block becomes a hole; join it with its neighbours',
  ],
  worst: [
    'take(name, size):',
    '  for each hole from left to right',
    '    if large enough and larger than best: best ← hole',
    '  if nothing was found: fail',
    '  cut size off the hole; the rest stays a hole',
    'free(name): the block becomes a hole; join it with its neighbours',
  ],
};

export function holesOf(blocks: readonly Block[], total: number): Hole[] {
  const out: Hole[] = [];
  let at = 0;
  for (const b of [...blocks].sort((x, y) => x.from - y.from)) {
    if (b.from > at) out.push({ from: at, size: b.from - at });
    at = b.from + b.size;
  }
  if (at < total) out.push({ from: at, size: total - at });
  return out;
}

/** Index of the hole that the strategy takes, or -1. */
export function chooseHole(holes: readonly Hole[], size: number, fit: Fit): number {
  let best = -1;
  holes.forEach((h, i) => {
    if (h.size < size) return;
    if (best < 0) best = i;
    else if (fit === 'best' && h.size < holes[best].size) best = i;
    else if (fit === 'worst' && h.size > holes[best].size) best = i;
  });
  return best;
}

/** Number of requests that cannot be served. */
function failures(ops: readonly SpaceOp[], total: number, fit: Fit): number {
  let blocks: Block[] = [];
  let failed = 0;
  for (const op of ops) {
    if (op.kind === 'free') blocks = blocks.filter((b) => b.name !== op.name);
    else {
      const holes = holesOf(blocks, total);
      const at = chooseHole(holes, op.size, fit);
      if (at < 0) failed++;
      else blocks.push({ name: op.name, from: holes[at].from, size: op.size });
    }
  }
  return failed;
}

export const MEMORY_FIT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'memory-fit',
  legend: [
    { state: 'visited', label: 'In use' },
    { state: 'default', label: 'Hole' },
    { state: 'compare', label: 'Hole being checked' },
    { state: 'found', label: 'Best hole so far' },
    { state: 'new', label: 'New block' },
    { state: 'removed', label: 'Freed / no room' },
  ],
  help: 'Write A20 to ask for 20 units under the name A, and -A to give them back. Change the strategy and compare which requests fail.',
  fields: [
    { id: 'fit', label: 'Strategy', kind: 'choice', default: 'first', options: FITS },
    {
      id: 'ops',
      label: 'Requests',
      kind: 'text',
      default: 'A30, B10, C15, D10, E25, -A, -C, F12, G28',
    },
    { id: 'total', label: 'Memory size', kind: 'number', default: '100', min: 10, max: 500 },
  ],
  examples: [
    {
      label: 'Room enough, but in pieces',
      values: { ops: 'A20, B20, C20, D20, E20, -B, -D, F30' },
    },
    { label: 'Neighbours join', values: { ops: 'A25, B25, C25, D25, -B, -C, E50' } },
    {
      label: 'Worst fit wins',
      values: { ops: 'A25, B5, C35, D35, -A, -C, E10, F16, G22', fit: 'worst' },
    },
  ],
  code: (v) => CODE[v['fit'] as Fit],
  random: (rand, v) => {
    const total = Number(v['total']) || 100;
    return { ops: randomSpaceOps(rand, Math.ceil(total / 12), Math.ceil(total / 4)) };
  },
  run: (v) => {
    const fit = v['fit'] as Fit;
    const total = parseOneInt(v['total'], 'the memory size', 10, 500);
    const ops = parseSpaceOps(v['ops'], 'requests', 500);
    const big = ops.find((o) => o.kind === 'take' && o.size > total);
    if (big) throw new InputError(`${big.name} asks for more than the whole memory of ${total}.`);

    let blocks: Block[] = [];
    let checking = -1;
    let best = -1;
    let fresh = '';
    let leaving = '';
    let now = -1;
    const verdict: (VisualState | undefined)[] = [];
    const free = () => holesOf(blocks, total).reduce((s, h) => s + h.size, 0);
    const largest = () => Math.max(0, ...holesOf(blocks, total).map((h) => h.size));
    const t = new SceneTracer(() => {
      const holes = holesOf(blocks, total);
      return {
        chips: [
          { label: 'free', value: free() },
          { label: 'largest hole', value: largest() },
          { label: 'failed', value: verdict.filter((x) => x === 'removed').length },
        ],
        panels: [
          {
            kind: 'cells',
            label: 'requests',
            cells: ops.map((o, i) => ({
              id: i,
              value: o.kind === 'take' ? `${o.name}${o.size}` : `−${o.name}`,
              state: i === now ? 'active' : (verdict[i] ?? 'default'),
              caption: verdict[i] ? (verdict[i] === 'removed' ? 'failed' : 'ok') : '',
            })),
          },
          {
            kind: 'spans',
            label: 'memory',
            min: 0,
            max: total,
            rows: ['used', 'holes'],
            spans: [
              ...blocks.map((b) => ({
                id: b.name,
                label: `${b.name} ${b.size}`,
                from: b.from,
                to: b.from + b.size,
                row: 0,
                state:
                  b.name === leaving
                    ? ('removed' as const)
                    : b.name === fresh
                      ? ('new' as const)
                      : ('visited' as const),
              })),
              ...holes.map((h, i) => ({
                id: `hole ${h.from}`,
                label: `${h.size}`,
                from: h.from,
                to: h.from + h.size,
                row: 1,
                state:
                  i === best
                    ? ('found' as const)
                    : i === checking
                      ? ('compare' as const)
                      : ('default' as const),
              })),
            ],
          },
        ],
      };
    });
    const vars = () => ({ free: free(), 'largest hole': largest() });
    const idea = {
      first: 'First fit takes the first hole that is large enough.',
      best: 'Best fit takes the smallest hole that is large enough, so that little is cut off.',
      worst: 'Worst fit takes the largest hole, so that the rest is still useful.',
    }[fit];
    t.snap(
      `Goal: give every program a connected piece of memory, and waste as little as possible. Freed blocks leave holes between the others. ${idea}`,
      -1,
      vars(),
    );
    ops.forEach((op, i) => {
      now = i;
      fresh = '';
      if (op.kind === 'free') {
        const block = blocks.find((b) => b.name === op.name);
        if (!block) {
          t.snap(`${op.name} never got any memory, so there is nothing to free.`, 5, vars());
          verdict[i] = 'found';
          return;
        }
        leaving = op.name;
        t.snap(`${op.name} gives its ${block.size} units back.`, 5, vars());
        leaving = '';
        blocks = blocks.filter((b) => b !== block);
        const hole = holesOf(blocks, total).find(
          (h) => h.from <= block.from && block.from < h.from + h.size,
        )!;
        t.snap(
          hole.size > block.size
            ? `The new hole touches free memory, so they join into one hole of ${hole.size} at ${hole.from}.`
            : `A hole of ${hole.size} units is left at ${hole.from}.`,
          5,
          vars(),
        );
        verdict[i] = 'found';
        return;
      }
      const holes = holesOf(blocks, total);
      const target = chooseHole(holes, op.size, fit);
      for (let h = 0; h < holes.length; h++) {
        checking = h;
        const fits = holes[h].size >= op.size;
        const better = chooseHole(holes.slice(0, h + 1), op.size, fit) === h;
        const note = !fits
          ? `${op.name} needs ${op.size}: the hole of ${holes[h].size} at ${holes[h].from} is too small.`
          : better
            ? `${op.name} needs ${op.size}: the hole of ${holes[h].size} at ${holes[h].from} is large enough${fit === 'first' ? '. First fit stops here' : best < 0 ? ' and is the first candidate' : `, and ${fit === 'best' ? 'smaller' : 'larger'} than ${holes[best].size}`}.`
            : `The hole of ${holes[h].size} at ${holes[h].from} is large enough, but not better than ${holes[best].size}.`;
        if (better) best = h;
        t.snap(note, fits ? 2 : 1, { ...vars(), need: op.size });
        if (fits && fit === 'first') break;
      }
      checking = best = -1;
      if (target < 0) {
        verdict[i] = 'removed';
        t.snap(
          free() >= op.size
            ? `No hole is large enough for ${op.size}, although ${free()} units are free in total. This is external fragmentation: free memory in pieces that are too small.`
            : `Only ${free()} units are free, so ${op.size} cannot be given to ${op.name}.`,
          3,
          vars(),
        );
        return;
      }
      const hole = holes[target];
      blocks = [...blocks, { name: op.name, from: hole.from, size: op.size }];
      fresh = op.name;
      verdict[i] = 'found';
      t.snap(
        `${op.name} gets ${hole.from}–${hole.from + op.size - 1}. ${hole.size > op.size ? `A hole of ${hole.size} − ${op.size} = ${hole.size - op.size} is left.` : 'The hole is filled exactly.'}`,
        4,
        vars(),
      );
    });
    now = -1;
    fresh = '';
    const count = holesOf(blocks, total).length;
    return t.finish(
      `${plural(failures(ops, total, fit), 'request')} failed. ${free()} units are free in ${plural(count, 'hole')}, the largest has ${largest()}. Failed requests per strategy: ${FITS.map((f) => `${f.label.toLowerCase()} ${failures(ops, total, f.id)}`).join(', ')}. None of them is best for every input.`,
      0,
      {
        failed: failures(ops, total, fit),
        free: free(),
        layout: [...blocks]
          .sort((a, b) => a.from - b.from)
          .map((b) => `${b.name}@${b.from}`)
          .join(' '),
      },
    );
  },
};
