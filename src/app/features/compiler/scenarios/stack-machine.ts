import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { MachineState, compileBytecode, opText, step } from './bytecode';
import { SAMPLE_PROGRAMS, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, codePanel, programField } from './program-view';

const PROGRAM = 'let x = 3;\nlet y = (x + 4) * 2;\nif (y > 10) {\n  print y - x;\n}';
const MAX_STEPS = 400;

export const STACK_MACHINE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'stack-machine',
  legend: [
    { state: 'active', label: 'Instruction being run (pc)' },
    { state: 'new', label: 'Just pushed or written' },
    { state: 'found', label: 'Printed' },
  ],
  help: PROGRAM_HELP + ` The program is compiled to bytecode and run, at most ${MAX_STEPS} steps.`,
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'Factorial loop', values: { program: oneLineProgram(SAMPLE_PROGRAMS[0]) } },
    { label: 'If and else', values: { program: oneLineProgram(SAMPLE_PROGRAMS[1]) } },
  ],
  code: () => [
    'compile: a value is pushed; an operator pops its operands and pushes the result',
    'PUSH n, LOAD x: push a number or the value of a variable',
    'STORE x: pop into a variable;   PRINT: pop and print',
    'ADD, MUL, LT, NEG …: pop the operands, push the result',
    'JZ n: pop; jump to n if it is 0 (false);   JMP n: always jump',
    'HALT: stop',
  ],
  random: (rand) => ({
    program: oneLineProgram(SAMPLE_PROGRAMS[Math.floor(rand() * SAMPLE_PROGRAMS.length)]),
  }),
  run: (v) => {
    const code = compileBytecode(parseProgram(v['program']));
    let s: MachineState = { pc: 0, stack: [], vars: new Map(), output: [] };
    let pushed = false;
    let wrote = '';
    let steps = 0;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'pc', value: s.pc },
        { label: 'steps', value: steps },
      ],
      panels: [
        codePanel(
          'bytecode',
          code.map(opText),
          (i) => (i === s.pc ? 'active' : undefined),
          undefined,
          120,
        ),
        cellsPanel(
          'operand stack (top on the right)',
          s.stack,
          pushed && s.stack.length ? { [s.stack.length - 1]: 'new' } : {},
          s.stack.length ? [{ index: s.stack.length - 1, label: 'top', tone: 'active' }] : [],
        ),
        {
          kind: 'cells',
          label: 'variables',
          cells: [...s.vars].map(([name, value]) => ({
            id: name,
            value,
            caption: name,
            state: name === wrote ? 'new' : 'default',
          })),
        },
        cellsPanel('output', s.output, Object.fromEntries(s.output.map((_, i) => [i, 'found']))),
      ],
    }));
    const vars = () => ({ pc: s.pc, stack: s.stack.join(' ') || '–' });

    t.snap(
      `Goal: run the program on a stack machine, like the JVM, Python or WebAssembly. The program was compiled to ${plural(code.length, 'instruction')} of bytecode. There are no registers: every instruction takes its operands from the top of a stack and puts its result back there.`,
      0,
      vars(),
    );
    while (code[s.pc].op !== 'HALT' && steps < MAX_STEPS) {
      const before = s.stack.length;
      const r = step(code, s);
      const op = code[s.pc];
      s = r.next;
      steps++;
      pushed = s.stack.length >= before && op.op !== 'JMP';
      wrote = op.op === 'STORE' ? op.name : '';
      t.snap(r.note, r.line, vars());
    }
    pushed = false;
    wrote = '';
    const halted = code[s.pc].op === 'HALT';
    return t.finish(
      halted
        ? `HALT after ${plural(steps, 'step')}. Output: ${s.output.join(', ') || 'nothing'}. An interpreter for such bytecode is a loop with one case per instruction – simple and portable.`
        : `Stopped after ${MAX_STEPS} steps – the loop may never end.`,
      5,
      { steps, output: s.output.join(' ') },
    );
  },
};
