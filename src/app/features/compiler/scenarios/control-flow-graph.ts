import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphPanel, SceneTracer, graphPanel, plural } from '../../../ui/scene-view/scene';
import { SAMPLE_PROGRAMS, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, codePanel, programField } from './program-view';
import { Block, Instr, basicBlocks, genTac, instrText, leaders } from './tac';

const PROGRAM = SAMPLE_PROGRAMS[2];

export const blockName = (b: number): string => `B${b + 1}`;

/** Blocks in a column; jumps forward and back are bent to the side. */
export function cfgPanel(
  label: string,
  blocks: readonly Block[],
  shown: (b: number) => boolean,
  stateOf: (b: number) => VisualState | undefined,
  edgeShown: (from: number, to: number) => boolean = () => true,
  edgeState: (from: number, to: number) => VisualState | undefined = () => undefined,
  sub: (b: Block) => string = (b) => (b.to - b.from === 1 ? `${b.from}` : `${b.from}–${b.to - 1}`),
): GraphPanel {
  return graphPanel(
    label,
    blocks
      .filter((b) => shown(b.id))
      .map((b) => ({
        id: b.id,
        x: 0,
        y: b.id * 84,
        label: blockName(b.id),
        sub: sub(b),
        shape: 'rect' as const,
        width: 64,
        state: stateOf(b.id) ?? 'default',
        badge: b.id === 0 ? 'entry' : !b.succ.length ? 'exit' : undefined,
      })),
    blocks.flatMap((b) =>
      b.succ
        .filter((s) => shown(b.id) && shown(s) && edgeShown(b.id, s))
        .map((s) => {
          const jump = s !== b.id + 1;
          const span = Math.abs(s - b.id);
          return {
            id: `${b.id}>${s}`,
            from: b.id,
            to: s,
            directed: true,
            // negative bends: forward jumps pass on the right, back edges on the left
            curve: jump ? -(40 + span * 18) : undefined,
            label: jump ? (s < b.id ? 'back' : 'jump') : undefined,
            state: edgeState(b.id, s) ?? 'default',
          };
        }),
    ),
    20,
  );
}

const leaderWhy = (code: readonly Instr[], i: number): [string, number] => {
  if (i === 0) return ['it is the first instruction – where the program is entered', 0];
  if (code[i].op === 'label')
    return [`it is the label ${(code[i] as { name: string }).name}, so a jump can land here`, 1];
  return [
    `it comes right after the jump "${instrText(code[i - 1])}", so control may arrive here by falling through`,
    2,
  ];
};

export const CONTROL_FLOW_GRAPH: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'control-flow-graph',
  legend: [
    { state: 'active', label: 'Current' },
    { state: 'found', label: 'Leader: a block starts here' },
    { state: 'new', label: 'Just added' },
  ],
  help: PROGRAM_HELP + ' The program is first turned into three-address code (see that topic).',
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'Factorial loop', values: { program: oneLineProgram(SAMPLE_PROGRAMS[0]) } },
    { label: 'If and else', values: { program: oneLineProgram(SAMPLE_PROGRAMS[1]) } },
    {
      label: 'Loop with an if',
      values: {
        program: oneLineProgram(
          'let i = 0;\nwhile (i < 6) {\n  if (i % 2 == 0) {\n    print i;\n  }\n  i = i + 1;\n}',
        ),
      },
    },
  ],
  code: () => [
    'the first instruction is a leader',
    'every jump target (a label) is a leader',
    'every instruction right after a jump is a leader',
    'a basic block runs from a leader up to (not including) the next leader',
    'edges: to the jump target, and to the next block unless the block ends with goto',
    'done: the control-flow graph',
  ],
  random: (rand) => ({
    program: oneLineProgram(SAMPLE_PROGRAMS[Math.floor(rand() * SAMPLE_PROGRAMS.length)]),
  }),
  run: (v) => {
    const code = genTac(parseProgram(v['program']));
    const blocks = basicBlocks(code);
    const lead = leaders(code);
    const found = new Set<number>();
    let current = -1;
    let cut = false;
    let shownBlocks = 0;
    let focusBlock = -1;
    const edges = new Set<string>();
    let freshEdge = '';
    const blockOf = (i: number) => blocks.findIndex((b) => i >= b.from && i < b.to);

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'leaders', value: found.size },
        { label: 'blocks', value: shownBlocks },
      ],
      panels: [
        codePanel(
          'three-address code',
          code.map(instrText),
          (i) =>
            i === current
              ? 'active'
              : found.has(i)
                ? 'found'
                : cut && blockOf(i) === focusBlock
                  ? 'new'
                  : undefined,
          cut
            ? code.map((_, i) => (lead.includes(i) ? `${blockName(blockOf(i))} ${i}` : `${i}`))
            : undefined,
        ),
        cfgPanel(
          'control-flow graph',
          blocks,
          (b) => b < shownBlocks,
          (b) => (b === focusBlock ? 'active' : undefined),
          (a, b) => edges.has(`${a}>${b}`),
          (a, b) => (`${a}>${b}` === freshEdge ? 'new' : undefined),
        ),
      ],
    }));
    const vars = () => ({ leaders: found.size, blocks: shownBlocks, edges: edges.size });

    t.snap(
      'Goal: cut the code into basic blocks – straight runs that are always executed from the first to the last instruction, with no jump in or out in the middle – and connect them by the possible jumps. The result, the control-flow graph, is what loop detection and data-flow analysis work on.',
      -1,
      vars(),
    );
    for (const i of lead) {
      current = i;
      found.add(i);
      const [why, line] = leaderWhy(code, i);
      t.snap(`Instruction ${i} (${instrText(code[i])}) is a leader: ${why}.`, line, vars());
    }
    current = -1;
    cut = true;
    for (const b of blocks) {
      shownBlocks = b.id + 1;
      focusBlock = b.id;
      t.snap(
        `${blockName(b.id)} = instructions ${b.from}${b.to - b.from > 1 ? `–${b.to - 1}` : ''}: ${code.slice(b.from, b.to).map(instrText).join('; ')}.`,
        3,
        vars(),
      );
    }
    for (const b of blocks) {
      focusBlock = b.id;
      const last = code[b.to - 1];
      for (const s of b.succ) {
        edges.add(`${b.id}>${s}`);
        freshEdge = `${b.id}>${s}`;
        const why =
          s === b.id + 1 && last.op !== 'goto'
            ? last.op === 'iffalse'
              ? 'when the condition is true, execution falls through'
              : 'execution simply continues'
            : last.op === 'goto'
              ? `"${instrText(last)}" always jumps there`
              : `"${instrText(last)}" jumps there when the condition is false`;
        t.snap(
          `Edge ${blockName(b.id)} → ${blockName(s)}: ${why}${s <= b.id ? ' – a back edge, so this is a loop' : ''}.`,
          4,
          vars(),
        );
      }
      if (!b.succ.length) {
        freshEdge = '';
        t.snap(`${blockName(b.id)} is the last block: the program ends after it.`, 4, vars());
      }
    }
    focusBlock = -1;
    freshEdge = '';
    const loops = blocks.filter((b) => b.succ.some((s) => s <= b.id)).length;
    return t.finish(
      `Done: ${plural(code.length, 'instruction')} in ${plural(blocks.length, 'basic block')}, ${plural(edges.size, 'edge')}${loops ? `, ${plural(loops, 'back edge')} (loops)` : ''}. Inside a block, optimisations can treat code as straight-line; across blocks they follow the edges.`,
      5,
      { blocks: blocks.length, edges: edges.size },
    );
  },
};
