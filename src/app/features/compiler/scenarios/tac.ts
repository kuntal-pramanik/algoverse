import { Expr, Stmt, evalBinary } from './mini';

/** One three-address instruction. Operands are names, temporaries (t1…) or number literals. */
export type Instr =
  | { readonly op: 'copy'; readonly dst: string; readonly a: string }
  | {
      readonly op: 'bin';
      readonly dst: string;
      readonly a: string;
      readonly o: string;
      readonly b: string;
    }
  | { readonly op: 'un'; readonly dst: string; readonly o: string; readonly a: string }
  | { readonly op: 'print'; readonly a: string }
  | { readonly op: 'label'; readonly name: string }
  | { readonly op: 'goto'; readonly label: string }
  | { readonly op: 'iffalse'; readonly a: string; readonly label: string };

export function instrText(i: Instr): string {
  switch (i.op) {
    case 'copy':
      return `${i.dst} = ${i.a}`;
    case 'bin':
      return `${i.dst} = ${i.a} ${i.o} ${i.b}`;
    case 'un':
      return `${i.dst} = ${i.o}${i.a}`;
    case 'print':
      return `print ${i.a}`;
    case 'label':
      return `${i.name}:`;
    case 'goto':
      return `goto ${i.label}`;
    case 'iffalse':
      return `ifFalse ${i.a} goto ${i.label}`;
  }
}

export const isConst = (a: string): boolean => /^-?\d+$/.test(a);
export const isTemp = (a: string): boolean => /^t\d+$/.test(a);

/** Name written by an instruction, if any. */
export const defOf = (i: Instr): string | null =>
  i.op === 'copy' || i.op === 'bin' || i.op === 'un' ? i.dst : null;

/** Names (not literals) read by an instruction. */
export function usesOf(i: Instr): string[] {
  const xs =
    i.op === 'copy' || i.op === 'un' || i.op === 'print' || i.op === 'iffalse'
      ? [i.a]
      : i.op === 'bin'
        ? [i.a, i.b]
        : [];
  return xs.filter((x) => !isConst(x));
}

/** What the generator did for one expression node or statement, for the step notes. */
export interface GenEvent {
  readonly instr: Instr | null;
  /** Expression node whose value the instruction computes, if any. */
  readonly node: Expr | null;
  readonly stmt: Stmt;
  readonly why: string;
}

/** Three-address code of a program; `on` sees every emitted instruction. */
export function genTac(
  program: readonly Stmt[],
  on: (e: GenEvent) => void = () => undefined,
): Instr[] {
  const code: Instr[] = [];
  let temps = 0;
  let labels = 0;
  const newLabel = () => `L${++labels}`;
  let stmt: Stmt = program[0];
  const emit = (instr: Instr, node: Expr | null, why: string) => {
    code.push(instr);
    on({ instr, node, stmt, why });
  };
  const opnd = (e: Expr): string | null =>
    e.k === 'num'
      ? String(e.v)
      : e.k === 'bool'
        ? e.v
          ? '1'
          : '0'
        : e.k === 'var'
          ? e.name
          : null;
  /** Code for `e`; the value ends up in `dst` (or a new temporary). Returns where it is. */
  const gen = (e: Expr, dst?: string): string => {
    const simple = opnd(e);
    if (simple !== null) {
      if (dst) emit({ op: 'copy', dst, a: simple }, e, `${dst} gets ${simple}`);
      return dst ?? simple;
    }
    if (e.k === 'un') {
      const a = gen(e.e);
      const d = dst ?? `t${++temps}`;
      emit({ op: 'un', dst: d, o: e.op, a }, e, `${e.op}${a} goes into ${d}`);
      return d;
    }
    if (e.k !== 'bin') return dst ?? '0';
    const a = gen(e.l);
    const b = gen(e.r);
    const d = dst ?? `t${++temps}`;
    emit(
      { op: 'bin', dst: d, a, o: e.op, b },
      e,
      dst
        ? `the result goes straight into ${d}`
        : `the result needs a name: the new temporary ${d}`,
    );
    return d;
  };
  const walk = (stmts: readonly Stmt[]) => {
    for (const s of stmts) {
      stmt = s;
      if (s.k === 'let' || s.k === 'set') gen(s.e, s.name);
      else if (s.k === 'print') {
        const a = gen(s.e);
        emit({ op: 'print', a }, null, `print the value in ${a}`);
      } else if (s.k === 'if') {
        const c = gen(s.c);
        const elseL = newLabel();
        const endL = s.else ? newLabel() : elseL;
        emit(
          { op: 'iffalse', a: c, label: elseL },
          null,
          `when the condition is false, jump past the then-part to ${elseL}`,
        );
        walk(s.then);
        stmt = s;
        if (s.else) {
          emit(
            { op: 'goto', label: endL },
            null,
            `after the then-part, jump over the else-part to ${endL}`,
          );
          emit({ op: 'label', name: elseL }, null, `${elseL}: the else-part starts here`);
          walk(s.else);
          stmt = s;
        }
        emit({ op: 'label', name: endL }, null, `${endL}: both ways meet again`);
      } else if (s.k === 'while') {
        const top = newLabel();
        const end = newLabel();
        emit({ op: 'label', name: top }, null, `${top}: the loop test starts here`);
        const c = gen(s.c);
        emit(
          { op: 'iffalse', a: c, label: end },
          null,
          `when the condition is false, leave the loop: jump to ${end}`,
        );
        walk(s.body);
        stmt = s;
        emit({ op: 'goto', label: top }, null, `back to the test at ${top}`);
        emit({ op: 'label', name: end }, null, `${end}: after the loop`);
      } else walk(s.body);
    }
  };
  walk(program);
  return code;
}

export interface TacRun {
  readonly output: number[];
  readonly steps: number;
  readonly finished: boolean;
  readonly env: ReadonlyMap<string, number>;
}

/** Runs three-address code; stops after `limit` instructions. */
export function runTac(code: readonly Instr[], limit = 5000): TacRun {
  const env = new Map<string, number>();
  const output: number[] = [];
  const val = (a: string) => (isConst(a) ? Number(a) : (env.get(a) ?? 0));
  const at = new Map<string, number>();
  code.forEach((c, i) => c.op === 'label' && at.set(c.name, i));
  let pc = 0;
  let steps = 0;
  while (pc < code.length && steps < limit) {
    const c = code[pc++];
    if (c.op !== 'label') steps++;
    switch (c.op) {
      case 'copy':
        env.set(c.dst, val(c.a));
        break;
      case 'bin':
        env.set(c.dst, evalBinary(c.o, val(c.a), val(c.b)) ?? 0);
        break;
      case 'un':
        env.set(c.dst, c.o === '-' ? -val(c.a) : +!val(c.a));
        break;
      case 'print':
        output.push(val(c.a));
        break;
      case 'goto':
        pc = at.get(c.label)!;
        break;
      case 'iffalse':
        if (!val(c.a)) pc = at.get(c.label)!;
        break;
    }
  }
  return { output, steps, finished: pc >= code.length, env };
}

export interface Block {
  readonly id: number;
  /** First and one-past-last instruction. */
  readonly from: number;
  readonly to: number;
  readonly succ: readonly number[];
}

/** Leaders: the first instruction, every jump target and every instruction after a jump. */
export function leaders(code: readonly Instr[]): number[] {
  const out = new Set<number>([0]);
  code.forEach((c, i) => {
    if (c.op === 'label') out.add(i);
    if ((c.op === 'goto' || c.op === 'iffalse') && i + 1 < code.length) out.add(i + 1);
  });
  return [...out].filter((i) => i < code.length).sort((a, b) => a - b);
}

/** Basic blocks and the edges of the control-flow graph. */
export function basicBlocks(code: readonly Instr[]): Block[] {
  if (!code.length) return [];
  const starts = leaders(code);
  const blockAt = new Map<string, number>();
  starts.forEach((s, b) => {
    const c = code[s];
    if (c.op === 'label') blockAt.set(c.name, b);
  });
  return starts.map((from, id) => {
    const to = starts[id + 1] ?? code.length;
    const last = code[to - 1];
    const succ: number[] = [];
    if (last.op === 'goto') succ.push(blockAt.get(last.label)!);
    else {
      if (last.op === 'iffalse') succ.push(blockAt.get(last.label)!);
      if (id + 1 < starts.length) succ.unshift(id + 1);
    }
    return { id, from, to, succ: [...new Set(succ)] };
  });
}
