import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';
import { evalBinary, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, codePanel, programField } from './program-view';
import { Instr, basicBlocks, defOf, genTac, instrText, isConst, runTac, usesOf } from './tac';

const PROGRAM =
  'let a = 2 * 3;\nlet b = a + 4;\nlet c = b * 0 + a;\nif (b > 9) {\n  print c;\n} else {\n  print b - a;\n}';
const SAMPLES = [
  PROGRAM,
  'let x = 5;\nlet y = x * 1 + 0;\nlet unused = y * 100;\nprint y + x;',
  'let debug = 0;\nlet n = 3;\nif (debug == 1) {\n  print 999;\n}\nprint n * n;',
  'let k = 4;\nlet i = 0;\nwhile (i < k) {\n  print i * (k - 2);\n  i = i + 1;\n}',
];

export interface Change {
  readonly kind: 'replace' | 'delete';
  readonly at: readonly number[];
  readonly instr?: Instr;
  readonly note: string;
  readonly line: number;
}

/** Algebra with one constant: x + 0, x * 1, x * 0 … */
function simplify(i: Extract<Instr, { op: 'bin' }>): { a: string; why: string } | null {
  const { a, b, o } = i;
  if (o === '+' && b === '0') return { a, why: `${a} + 0 is just ${a}` };
  if (o === '+' && a === '0') return { a: b, why: `0 + ${b} is just ${b}` };
  if (o === '-' && b === '0') return { a, why: `${a} − 0 is just ${a}` };
  if (o === '*' && b === '1') return { a, why: `${a} * 1 is just ${a}` };
  if (o === '*' && a === '1') return { a: b, why: `1 * ${b} is just ${b}` };
  if (o === '*' && (a === '0' || b === '0')) return { a: '0', why: 'anything times 0 is 0' };
  return null;
}

/** The first possible clean-up, or null when the code cannot be improved any more. */
export function nextChange(code: readonly Instr[]): Change | null {
  // 1. propagate and fold constants inside each block
  for (const b of basicBlocks(code)) {
    const known = new Map<string, string>();
    for (let i = b.from; i < b.to; i++) {
      const c = code[i];
      const sub = (x: string) => known.get(x) ?? x;
      const used = usesOf(c).filter((x) => known.has(x));
      if (used.length) {
        const swapped: Instr =
          c.op === 'bin'
            ? { ...c, a: sub(c.a), b: sub(c.b) }
            : c.op === 'copy' || c.op === 'un' || c.op === 'print' || c.op === 'iffalse'
              ? { ...c, a: sub(c.a) }
              : c;
        return {
          kind: 'replace',
          at: [i],
          instr: swapped,
          note: `${used.map((x) => `${x} is ${known.get(x)} here`).join(' and ')} (set earlier in this block), so use the number: ${instrText(swapped)}`,
          line: 0,
        };
      }
      if (c.op === 'bin' && isConst(c.a) && isConst(c.b)) {
        const r = evalBinary(c.o, Number(c.a), Number(c.b));
        if (r !== null) {
          const instr: Instr = { op: 'copy', dst: c.dst, a: String(r) };
          return {
            kind: 'replace',
            at: [i],
            instr,
            note: `${c.a} ${c.o} ${c.b} can be calculated now: ${instrText(instr)}`,
            line: 1,
          };
        }
      }
      if (c.op === 'un' && isConst(c.a)) {
        const r = c.o === '-' ? -Number(c.a) : +!Number(c.a);
        const instr: Instr = { op: 'copy', dst: c.dst, a: String(r) };
        return {
          kind: 'replace',
          at: [i],
          instr,
          note: `${c.o}${c.a} is ${r}: ${instrText(instr)}`,
          line: 1,
        };
      }
      if (c.op === 'bin') {
        const s = simplify(c);
        if (s) {
          const instr: Instr = { op: 'copy', dst: c.dst, a: s.a };
          return {
            kind: 'replace',
            at: [i],
            instr,
            note: `${s.why}: ${instrText(instr)}`,
            line: 1,
          };
        }
      }
      if (c.op === 'iffalse' && isConst(c.a)) {
        return Number(c.a)
          ? {
              kind: 'delete',
              at: [i],
              note: `The condition is ${c.a} – always true – so "${instrText(c)}" never jumps: delete it`,
              line: 2,
            }
          : {
              kind: 'replace',
              at: [i],
              instr: { op: 'goto', label: c.label },
              note: `The condition is 0 – always false – so the jump always happens: goto ${c.label}`,
              line: 2,
            };
      }
      const d = defOf(c);
      if (d) {
        known.delete(d);
        if (c.op === 'copy' && isConst(c.a)) known.set(d, c.a);
      }
    }
  }
  // 2. unreachable blocks
  const blocks = basicBlocks(code);
  const seen = new Set<number>([0]);
  const todo = [0];
  while (todo.length)
    for (const s of blocks[todo.pop()!]?.succ ?? [])
      if (!seen.has(s)) {
        seen.add(s);
        todo.push(s);
      }
  const dead = blocks.find(
    (b) => !seen.has(b.id) && code.slice(b.from, b.to).some((c) => c.op !== 'label'),
  );
  if (dead) {
    const at = Array.from({ length: dead.to - dead.from }, (_, k) => dead.from + k).filter(
      (i) => code[i].op !== 'label',
    );
    return {
      kind: 'delete',
      at,
      note: `No path from the start reaches ${at.length === 1 ? 'this instruction' : 'these instructions'} any more: delete ${plural(at.length, 'instruction')}`,
      line: 3,
    };
  }
  // 3. jumps to the very next instruction, labels nobody jumps to
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    const nextLabel = code[i + 1];
    if (c.op === 'goto' && nextLabel?.op === 'label' && nextLabel.name === c.label)
      return {
        kind: 'delete',
        at: [i],
        note: `"goto ${c.label}" jumps to the next line anyway: delete it`,
        line: 3,
      };
    if (
      c.op === 'label' &&
      !code.some((x) => (x.op === 'goto' || x.op === 'iffalse') && x.label === c.name)
    )
      return {
        kind: 'delete',
        at: [i],
        note: `No jump goes to ${c.name} any more: delete the label`,
        line: 3,
      };
  }
  // 4. assignments nobody reads
  const read = new Set(code.flatMap(usesOf));
  const i = code.findIndex((c) => {
    const d = defOf(c);
    return d !== null && !read.has(d);
  });
  if (i >= 0)
    return {
      kind: 'delete',
      at: [i],
      note: `${defOf(code[i])} is never read anywhere, so "${instrText(code[i])}" is dead code: delete it`,
      line: 4,
    };
  return null;
}

/** Applies clean-ups until none is left. */
export function optimise(code: readonly Instr[]): Instr[] {
  let out = [...code];
  for (let n = 0; n < 500; n++) {
    const c = nextChange(out);
    if (!c) break;
    out = apply(out, c);
  }
  return out;
}

const apply = (code: readonly Instr[], c: Change): Instr[] =>
  c.kind === 'replace'
    ? code.map((x, i) => (i === c.at[0] ? c.instr! : x))
    : code.filter((_, i) => !c.at.includes(i));

export const CONSTANT_FOLDING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'constant-folding',
  legend: [
    { state: 'new', label: 'Just simplified' },
    { state: 'removed', label: 'About to be deleted' },
  ],
  help:
    PROGRAM_HELP +
    ' The program is turned into three-address code first; then the clean-ups run until nothing changes.',
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'Algebra and dead code', values: { program: oneLineProgram(SAMPLES[1]) } },
    { label: 'Debug code disappears', values: { program: oneLineProgram(SAMPLES[2]) } },
    { label: 'A loop', values: { program: oneLineProgram(SAMPLES[3]) } },
  ],
  code: () => [
    'inside a block: a variable known to hold a constant is replaced by it (propagation)',
    'an operator on constants is calculated now (folding); x + 0, x * 1, x * 0 are simplified',
    'a jump on a constant condition becomes goto, or disappears',
    'delete what can no longer be reached, jumps to the next line and unused labels',
    'delete assignments whose value nobody reads (dead code)',
    'repeat until nothing changes',
  ],
  random: (rand) => ({ program: oneLineProgram(SAMPLES[Math.floor(rand() * SAMPLES.length)]) }),
  run: (v) => {
    const original = genTac(parseProgram(v['program']));
    let code = [...original];
    let mark: { at: readonly number[]; kind: Change['kind'] } | null = null;
    const before = runTac(original);
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'instructions', value: code.length },
        { label: 'at the start', value: original.length },
      ],
      panels: [
        codePanel('three-address code', code.map(instrText), (i) =>
          mark?.at.includes(i) ? (mark.kind === 'delete' ? 'removed' : 'new') : undefined,
        ),
      ],
    }));
    const vars = () => ({ instructions: code.length, executed: runTac(code).steps });

    t.snap(
      'Goal: make the code smaller and faster without changing what it prints. Small clean-ups feed each other: a known constant makes an operator foldable, a folded condition makes a branch unreachable, deleted code leaves variables unread. So they run again and again until nothing changes.',
      -1,
      vars(),
    );
    t.snap(
      `The three-address code of the program has ${plural(code.length, 'instruction')}; running it takes ${before.steps} steps. Look for the first thing that can be simplified.`,
      5,
      vars(),
    );
    for (let n = 0; n < 300; n++) {
      const c = nextChange(code);
      if (!c) break;
      if (c.kind === 'replace') {
        code = apply(code, c);
        mark = { at: c.at, kind: 'replace' };
        t.snap(`${c.note}.`, c.line, vars());
      } else {
        mark = { at: c.at, kind: 'delete' };
        t.snap(`${c.note}.`, c.line, vars());
        code = apply(code, c);
      }
    }
    mark = null;
    const after = runTac(code);
    return t.finish(
      `Nothing more to do: ${plural(original.length, 'instruction')} became ${code.length}, and running it takes ${after.steps} instead of ${before.steps} steps. It still prints ${after.output.join(', ') || 'nothing'}.`,
      5,
      { before: original.length, after: code.length, output: after.output.join(' ') },
    );
  },
};
