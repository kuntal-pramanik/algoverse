import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { blockName, cfgPanel } from './control-flow-graph';
import { SAMPLE_PROGRAMS, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, programField } from './program-view';
import { Block, Instr, basicBlocks, defOf, genTac, instrText, usesOf } from './tac';

const PROGRAM = SAMPLE_PROGRAMS[2];

export interface Liveness {
  readonly use: Set<string>[];
  readonly def: Set<string>[];
  readonly live: { in: Set<string>[]; out: Set<string>[] };
}

/** use and def of every block. */
export function useDef(
  code: readonly Instr[],
  blocks: readonly Block[],
): { use: Set<string>[]; def: Set<string>[] } {
  const use = blocks.map(() => new Set<string>());
  const def = blocks.map(() => new Set<string>());
  blocks.forEach((b) => {
    for (let i = b.from; i < b.to; i++) {
      usesOf(code[i]).forEach((x) => !def[b.id].has(x) && use[b.id].add(x));
      const d = defOf(code[i]);
      if (d) def[b.id].add(d);
    }
  });
  return { use, def };
}

/** Live variables at the entry and exit of every block. */
export function liveness(code: readonly Instr[], blocks: readonly Block[]): Liveness {
  const { use, def } = useDef(code, blocks);
  const live = {
    in: blocks.map(() => new Set<string>()),
    out: blocks.map(() => new Set<string>()),
  };
  for (let changed = true; changed;) {
    changed = false;
    for (let b = blocks.length - 1; b >= 0; b--) {
      const out = new Set(blocks[b].succ.flatMap((s) => [...live.in[s]]));
      const inn = new Set([...use[b], ...[...out].filter((x) => !def[b].has(x))]);
      if (inn.size !== live.in[b].size || out.size !== live.out[b].size) changed = true;
      live.in[b] = inn;
      live.out[b] = out;
    }
  }
  return { use, def, live };
}

/** Variables live right after each instruction (inside a block, walking backwards). */
export function liveAfter(
  code: readonly Instr[],
  blocks: readonly Block[],
  l: Liveness,
): Set<string>[] {
  const after: Set<string>[] = code.map(() => new Set());
  for (const b of blocks) {
    let live = new Set(l.live.out[b.id]);
    for (let i = b.to - 1; i >= b.from; i--) {
      after[i] = new Set(live);
      const d = defOf(code[i]);
      if (d) live.delete(d);
      live = new Set([...live, ...usesOf(code[i])]);
    }
  }
  return after;
}

const show = (s: ReadonlySet<string>) => [...s].sort().join(' ') || '∅';

export const LIVENESS_ANALYSIS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'liveness-analysis',
  legend: [
    { state: 'active', label: 'Block being updated' },
    { state: 'new', label: 'Grew in this step' },
    { state: 'found', label: 'Final' },
  ],
  help: PROGRAM_HELP + ' The program is turned into three-address code and basic blocks first.',
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'Factorial loop', values: { program: oneLineProgram(SAMPLE_PROGRAMS[0]) } },
    { label: 'If and else', values: { program: oneLineProgram(SAMPLE_PROGRAMS[1]) } },
    { label: 'Sum of squares', values: { program: oneLineProgram(SAMPLE_PROGRAMS[3]) } },
  ],
  code: () => [
    'per block: use = variables read before they are written in it; def = variables written in it',
    'in = out = ∅ for every block',
    'repeat until nothing changes, blocks from last to first:',
    '  out[B] = the union of in[S] over the successors S of B',
    '  in[B] = use[B] ∪ (out[B] − def[B])',
    'done: a variable is live where some path still reads it before writing it',
  ],
  random: (rand) => ({
    program: oneLineProgram(SAMPLE_PROGRAMS[Math.floor(rand() * SAMPLE_PROGRAMS.length)]),
  }),
  run: (v) => {
    const code = genTac(parseProgram(v['program']));
    const blocks = basicBlocks(code);
    const { use, def } = useDef(code, blocks);
    const live = {
      in: blocks.map(() => new Set<string>()),
      out: blocks.map(() => new Set<string>()),
    };
    let focus = -1;
    let grew: number[] = [];
    let done = false;
    let round = 0;
    let showSets = false;

    const t = new SceneTracer(() => ({
      chips: [{ label: 'round', value: round || '–' }],
      panels: [
        cfgPanel(
          'control-flow graph',
          blocks,
          () => true,
          (b) => (b === focus ? 'active' : done ? 'found' : undefined),
        ),
        matrixPanel(
          'sets per block',
          blocks.map((b) =>
            showSets
              ? [show(use[b.id]), show(def[b.id]), show(live.out[b.id]), show(live.in[b.id])]
              : ['', '', '', ''],
          ),
          (r, c) =>
            r === focus && grew.includes(c)
              ? 'new'
              : r === focus
                ? 'active'
                : done && c >= 2
                  ? 'found'
                  : undefined,
          {
            rows: blocks.map((b) => blockName(b.id)),
            cols: ['use', 'def', 'out', 'in'],
            cellSize: 96,
          },
        ),
      ],
    }));
    const vars = () => ({ round, block: focus >= 0 ? blockName(focus) : '–' });

    t.snap(
      'Goal: find out, at every point of the program, which variables are live – their current value may still be read later. Dead values need no register and their assignments can go. Information flows backwards: a read makes a variable live before it, a write ends that.',
      -1,
      vars(),
    );
    showSets = true;
    for (const b of blocks) {
      focus = b.id;
      grew = [0, 1];
      t.snap(
        `${blockName(b.id)}: ${code.slice(b.from, b.to).map(instrText).join('; ')}. Reads first: ${show(use[b.id])}; writes: ${show(def[b.id])}.`,
        0,
        vars(),
      );
    }
    focus = -1;
    grew = [];
    t.snap(
      'Start with nothing live anywhere, and grow the sets until they stop changing.',
      1,
      vars(),
    );
    for (let changed = true; changed && round < 20;) {
      changed = false;
      round++;
      for (let b = blocks.length - 1; b >= 0; b--) {
        focus = b;
        const out = new Set(blocks[b].succ.flatMap((s) => [...live.in[s]]));
        const inn = new Set([...use[b], ...[...out].filter((x) => !def[b].has(x))]);
        grew = [];
        if (out.size !== live.out[b].size) grew.push(2);
        if (inn.size !== live.in[b].size) grew.push(3);
        live.out[b] = out;
        live.in[b] = inn;
        if (!grew.length) continue;
        changed = true;
        const succ = blocks[b].succ.map(blockName).join(' and ');
        t.snap(
          `${blockName(b)}: out = ${succ ? `in of ${succ}` : '∅ (last block)'} = ${show(out)}; in = use ${show(use[b])} ∪ (out − def ${show(def[b])}) = ${show(inn)}.`,
          grew.includes(2) ? 3 : 4,
          vars(),
        );
      }
      focus = -1;
      grew = [];
      t.snap(
        changed
          ? `Round ${round} changed something – a set that grew can make the sets of earlier blocks grow. Go again.`
          : `Round ${round} changed nothing: this is the fixed point.`,
        2,
        vars(),
      );
    }
    done = true;
    const loopLive = blocks
      .filter((b) => b.succ.some((s) => s <= b.id))
      .flatMap((b) => [...live.out[b.id]]);
    return t.finish(
      `Done after ${plural(round, 'round')}. ${loopLive.length ? `${[...new Set(loopLive)].sort().join(', ')} stay live around the loop, because the next iteration reads them.` : ''} Register allocation uses exactly these sets: two variables that are live at the same time need different registers.`,
      5,
      { rounds: round, 'live at start': show(live.in[0]) },
    );
  },
};
