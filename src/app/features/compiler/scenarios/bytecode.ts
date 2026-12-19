import { Expr, Stmt, evalBinary } from './mini';

/** One stack-machine instruction; jump targets are instruction numbers. */
export type Op =
  | { readonly op: 'PUSH'; readonly n: number }
  | { readonly op: 'LOAD' | 'STORE'; readonly name: string }
  | { readonly op: 'BIN'; readonly o: string }
  | { readonly op: 'NEG' | 'NOT' | 'PRINT' | 'HALT' }
  | { readonly op: 'JMP' | 'JZ'; readonly to: number };

const BIN_NAME: Readonly<Record<string, string>> = {
  '+': 'ADD',
  '-': 'SUB',
  '*': 'MUL',
  '/': 'DIV',
  '%': 'MOD',
  '<': 'LT',
  '>': 'GT',
  '<=': 'LE',
  '>=': 'GE',
  '==': 'EQ',
  '!=': 'NE',
  '&&': 'AND',
  '||': 'OR',
};

export function opText(o: Op): string {
  switch (o.op) {
    case 'PUSH':
      return `PUSH ${o.n}`;
    case 'LOAD':
    case 'STORE':
      return `${o.op} ${o.name}`;
    case 'BIN':
      return BIN_NAME[o.o];
    case 'JMP':
    case 'JZ':
      return `${o.op} ${o.to}`;
    default:
      return o.op;
  }
}

/** Compiles a program for the stack machine; ends with HALT. */
export function compileBytecode(program: readonly Stmt[]): Op[] {
  const code: Op[] = [];
  const expr = (e: Expr): void => {
    switch (e.k) {
      case 'num':
        code.push({ op: 'PUSH', n: e.v });
        return;
      case 'bool':
        code.push({ op: 'PUSH', n: e.v ? 1 : 0 });
        return;
      case 'var':
        code.push({ op: 'LOAD', name: e.name });
        return;
      case 'un':
        expr(e.e);
        code.push({ op: e.op === '-' ? 'NEG' : 'NOT' });
        return;
      case 'bin':
        expr(e.l);
        expr(e.r);
        code.push({ op: 'BIN', o: e.op });
    }
  };
  /** A jump whose target is filled in later. */
  const hole = (op: 'JMP' | 'JZ'): number => code.push({ op, to: -1 }) - 1;
  const patch = (at: number) => {
    code[at] = { ...(code[at] as { op: 'JMP' | 'JZ'; to: number }), to: code.length };
  };
  const walk = (stmts: readonly Stmt[]) => {
    for (const s of stmts) {
      if (s.k === 'let' || s.k === 'set') {
        expr(s.e);
        code.push({ op: 'STORE', name: s.name });
      } else if (s.k === 'print') {
        expr(s.e);
        code.push({ op: 'PRINT' });
      } else if (s.k === 'if') {
        expr(s.c);
        const jz = hole('JZ');
        walk(s.then);
        if (s.else) {
          const jmp = hole('JMP');
          patch(jz);
          walk(s.else);
          patch(jmp);
        } else patch(jz);
      } else if (s.k === 'while') {
        const top = code.length;
        expr(s.c);
        const jz = hole('JZ');
        walk(s.body);
        code.push({ op: 'JMP', to: top });
        patch(jz);
      } else walk(s.body);
    }
  };
  walk(program);
  code.push({ op: 'HALT' });
  return code;
}

export interface MachineState {
  readonly pc: number;
  readonly stack: readonly number[];
  readonly vars: ReadonlyMap<string, number>;
  readonly output: readonly number[];
}

/** Executes one instruction; returns the next state and a sentence about it. */
export function step(
  code: readonly Op[],
  s: MachineState,
): { next: MachineState; note: string; line: number } {
  const o = code[s.pc];
  const stack = [...s.stack];
  const vars = new Map(s.vars);
  const output = [...s.output];
  let pc = s.pc + 1;
  let note = '';
  let line = 1;
  switch (o.op) {
    case 'PUSH':
      stack.push(o.n);
      note = `PUSH ${o.n}: put ${o.n} on the stack.`;
      break;
    case 'LOAD': {
      const v = vars.get(o.name) ?? 0;
      stack.push(v);
      note = `LOAD ${o.name}: push the value of ${o.name}, ${v}.`;
      break;
    }
    case 'STORE': {
      const v = stack.pop() ?? 0;
      vars.set(o.name, v);
      note = `STORE ${o.name}: pop ${v} into ${o.name}.`;
      line = 2;
      break;
    }
    case 'PRINT': {
      const v = stack.pop() ?? 0;
      output.push(v);
      note = `PRINT: pop ${v} and print it.`;
      line = 2;
      break;
    }
    case 'NEG':
    case 'NOT': {
      const a = stack.pop() ?? 0;
      const r = o.op === 'NEG' ? -a : +!a;
      stack.push(r);
      note = `${o.op}: pop ${a}, push ${r}.`;
      line = 3;
      break;
    }
    case 'BIN': {
      const b = stack.pop() ?? 0;
      const a = stack.pop() ?? 0;
      const r = evalBinary(o.o, a, b) ?? 0;
      stack.push(r);
      note = `${BIN_NAME[o.o]}: pop ${b} and ${a}, push ${a} ${o.o} ${b} = ${r}.`;
      line = 3;
      break;
    }
    case 'JZ': {
      const a = stack.pop() ?? 0;
      if (!a) pc = o.to;
      note = a
        ? `JZ ${o.to}: pop ${a} – not zero, so go on with ${pc}.`
        : `JZ ${o.to}: pop 0 (false) – jump to ${o.to}.`;
      line = 4;
      break;
    }
    case 'JMP':
      pc = o.to;
      note = `JMP ${o.to}: jump to ${o.to}.`;
      line = 4;
      break;
    case 'HALT':
      pc = s.pc;
      note = 'HALT: the program is finished.';
      line = 5;
      break;
  }
  return { next: { pc, stack, vars, output }, note, line };
}

/** Runs to HALT (or the step limit). */
export function execute(
  code: readonly Op[],
  limit = 5000,
): MachineState & { steps: number; halted: boolean } {
  let s: MachineState = { pc: 0, stack: [], vars: new Map(), output: [] };
  let steps = 0;
  while (code[s.pc].op !== 'HALT' && steps < limit) {
    s = step(code, s).next;
    steps++;
  }
  return { ...s, steps, halted: code[s.pc].op === 'HALT' };
}
