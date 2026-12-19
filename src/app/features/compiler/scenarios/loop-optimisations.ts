import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';
import { oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, codePanel, programField } from './program-view';
import { Instr, defOf, genTac, instrText, runTac, usesOf } from './tac';

const PROGRAM =
  'let n = 6;\nlet k = 3;\nlet s = 0;\nlet i = 0;\nwhile (i < n) {\n  let step = k * 2 + 1;\n  s = s + i * step;\n  i = i + 1;\n}\nprint s;';
const SAMPLES = [
  PROGRAM,
  'let w = 4;\nlet h = 5;\nlet i = 0;\nwhile (i < 3) {\n  let area = w * h;\n  print area + i;\n  i = i + 1;\n}',
  'let x = 10;\nlet c = 0;\nwhile (x > 0) {\n  x = x - 2;\n  c = c + 1;\n}\nprint c;',
];

/** The first loop: the label that a later goto jumps back to, and that goto. */
export function findLoop(code: readonly Instr[]): { head: number; back: number } | null {
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c.op !== 'goto') continue;
    const head = code.findIndex((x) => x.op === 'label' && x.name === c.label);
    if (head >= 0 && head < i) return { head, back: i };
  }
  return null;
}

/** Hoists invariant instructions of the first loop; reports every decision. */
export function hoist(code: readonly Instr[]): {
  code: Instr[];
  decisions: { at: number; moved: boolean; why: string }[];
} {
  const loop = findLoop(code);
  if (!loop) return { code: [...code], decisions: [] };
  const inLoop = code.slice(loop.head, loop.back + 1);
  const assigned = inLoop.map(defOf).filter((d): d is string => !!d);
  const count = (x: string) => assigned.filter((d) => d === x).length;
  const after = code.slice(loop.back + 1).flatMap(usesOf);
  const moved = new Set<number>();
  const decisions: { at: number; moved: boolean; why: string }[] = [];
  for (let i = loop.head + 1; i < loop.back; i++) {
    const c = code[i];
    const d = defOf(c);
    if (!d || (c.op !== 'bin' && c.op !== 'un' && c.op !== 'copy')) continue;
    const changing = usesOf(c).filter(
      (x) => count(x) > 0 && !code.some((y, j) => moved.has(j) && defOf(y) === x),
    );
    if (changing.length) {
      decisions.push({
        at: i,
        moved: false,
        why: `${changing.join(' and ')} ${changing.length > 1 ? 'change' : 'changes'} inside the loop, so the value differs per iteration`,
      });
      continue;
    }
    if (count(d) > 1) {
      decisions.push({ at: i, moved: false, why: `${d} is assigned more than once in the loop` });
      continue;
    }
    const readBefore = code.slice(loop.head, i).some((y) => usesOf(y).includes(d));
    if (readBefore) {
      decisions.push({
        at: i,
        moved: false,
        why: `${d} is read earlier in the loop, where it must still hold the value of the previous iteration`,
      });
      continue;
    }
    if (after.includes(d)) {
      decisions.push({
        at: i,
        moved: false,
        why: `${d} is read after the loop, and the loop might not run at all`,
      });
      continue;
    }
    moved.add(i);
    decisions.push({
      at: i,
      moved: true,
      why: usesOf(c).length
        ? `its operands ${usesOf(c).join(' and ')} do not change inside the loop`
        : 'it only uses constants',
    });
  }
  const pre = code.filter((_, j) => moved.has(j));
  const rest = code.filter((_, j) => !moved.has(j));
  const head = rest.indexOf(code[loop.head]);
  return { code: [...rest.slice(0, head), ...pre, ...rest.slice(head)], decisions };
}

/** Copies the test and body of the first loop once more, so one trip runs two iterations. */
export function unroll(code: readonly Instr[]): Instr[] {
  const loop = findLoop(code);
  if (!loop) return [...code];
  const body = code.slice(loop.head + 1, loop.back);
  return [...code.slice(0, loop.back), ...body, ...code.slice(loop.back)];
}

export const LOOP_OPTIMISATIONS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'loop-optimisations',
  legend: [
    { state: 'active', label: 'Loop / instruction checked' },
    { state: 'found', label: 'Invariant: moved out' },
    { state: 'removed', label: 'Must stay in the loop' },
    { state: 'new', label: 'New or copied code' },
  ],
  help:
    PROGRAM_HELP +
    ' The first while loop of the program is optimised. Both versions are run, and the steps are counted.',
  fields: [
    {
      id: 'opt',
      label: 'Optimisation',
      kind: 'choice',
      default: 'hoist',
      options: [
        { id: 'hoist', label: 'Move invariant code out' },
        { id: 'unroll', label: 'Unroll twice' },
      ],
    },
    programField(PROGRAM),
  ],
  examples: [
    { label: 'Area inside a loop', values: { program: oneLineProgram(SAMPLES[1]) } },
    { label: 'Nothing to move', values: { program: oneLineProgram(SAMPLES[2]) } },
    { label: 'Unroll a countdown', values: { opt: 'unroll', program: oneLineProgram(SAMPLES[2]) } },
  ],
  code: (v) =>
    v['opt'] === 'unroll'
      ? [
          'find a loop: a goto back to an earlier label',
          'copy the test and the body once more, before the jump back',
          'each trip now does up to two iterations – half the jumps back',
          'the copied test keeps it correct for an odd number of iterations',
          'done: compare the steps',
        ]
      : [
          'find a loop: a goto back to an earlier label',
          'invariant: every operand is a constant or is not changed inside the loop',
          '  and the target is assigned only here, not read earlier in the loop, not read after it',
          'move invariant instructions to a pre-header in front of the loop',
          'done: compare the steps',
        ],
  random: (rand) => ({ program: oneLineProgram(SAMPLES[Math.floor(rand() * SAMPLES.length)]) }),
  run: (v) => {
    const original = genTac(parseProgram(v['program']));
    const loop = findLoop(original);
    if (!loop) throw new InputError('The program has no while loop to optimise.');
    let code = original;
    let marks = new Map<number, VisualState>();
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'instructions', value: code.length },
        { label: 'steps when run', value: runTac(code).steps },
      ],
      panels: [codePanel('three-address code', code.map(instrText), (i) => marks.get(i))],
    }));
    const vars = () => ({ steps: runTac(code).steps });
    const loopMarks = (l: { head: number; back: number }) =>
      new Map(
        Array.from({ length: l.back - l.head + 1 }, (_, k) => [
          l.head + k,
          'active' as VisualState,
        ]),
      );

    const before = runTac(original);
    const unrolling = v['opt'] === 'unroll';
    t.snap(
      unrolling
        ? 'Goal: run a loop with fewer jumps. Unrolling copies the body, so one trip around the loop does the work of two iterations. Fewer jumps and larger straight blocks are faster on real processors – at the price of more code.'
        : 'Goal: stop recomputing the same value in every iteration. An instruction whose operands never change inside the loop gives the same result each time, so it can be computed once, before the loop.',
      -1,
      vars(),
    );
    marks = loopMarks(loop);
    const iterations = before.steps;
    t.snap(
      `The loop runs from instruction ${loop.head} (${instrText(original[loop.head])}) to the jump back at ${loop.back}. The whole program takes ${iterations} steps now.`,
      0,
      vars(),
    );
    if (unrolling) {
      code = unroll(original);
      const n = loop.back - loop.head - 1;
      marks = new Map(Array.from({ length: n }, (_, k) => [loop.back + k, 'new' as VisualState]));
      t.snap(
        `Copy the ${plural(n, 'instruction')} of the test and the body (${loop.head + 1}–${loop.back - 1}) in front of the jump back. The copied test still leaves the loop when the condition fails halfway.`,
        1,
        vars(),
      );
      marks = new Map();
      const after = runTac(code);
      return t.finish(
        `The program now takes ${after.steps} steps instead of ${before.steps} – ${before.steps - after.steps} fewer jumps back – and still prints ${after.output.join(', ') || 'nothing'}. The code grew from ${original.length} to ${code.length} instructions.`,
        4,
        { before: before.steps, after: after.steps, output: after.output.join(' ') },
      );
    }
    const { code: next, decisions } = hoist(original);
    for (const d of decisions) {
      marks = loopMarks(loop);
      marks.set(d.at, d.moved ? 'found' : 'removed');
      t.snap(
        d.moved
          ? `${instrText(original[d.at])} is loop-invariant: ${d.why}. It can move.`
          : `${instrText(original[d.at])} stays: ${d.why}.`,
        d.moved ? 1 : 2,
        vars(),
      );
    }
    const movedCount = decisions.filter((d) => d.moved).length;
    code = next;
    const head = code.indexOf(original[loop.head]);
    marks = new Map(
      Array.from({ length: movedCount }, (_, k) => [head - movedCount + k, 'new' as VisualState]),
    );
    t.snap(
      movedCount
        ? `Move ${plural(movedCount, 'instruction')} into a pre-header just before the loop label: computed once instead of in every iteration.`
        : 'Nothing is invariant: every computation depends on something the loop changes.',
      3,
      vars(),
    );
    marks = new Map();
    const after = runTac(code);
    return t.finish(
      `The program now takes ${after.steps} steps instead of ${before.steps}, and prints the same: ${after.output.join(', ') || 'nothing'}.`,
      4,
      { before: before.steps, after: after.steps, output: after.output.join(' ') },
    );
  },
};
