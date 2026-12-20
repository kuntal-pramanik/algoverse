import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { blockName, cfgPanel } from './control-flow-graph';
import { SAMPLE_PROGRAMS, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, codePanel, programField } from './program-view';
import { Block, Instr, basicBlocks, defOf, genTac, instrText, isTemp } from './tac';

const PROGRAM =
  'let x = 1;\nlet y = 0;\nwhile (x < 5) {\n  if (x % 2 == 0) {\n    y = y + x;\n  }\n  x = x + 1;\n}\nprint y;';

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const version = (name: string, n: number) => name + [...String(n)].map((d) => SUB[+d]).join('');

/** Dominator sets by the iterative algorithm; `steps` records every change. */
export function dominators(blocks: readonly Block[]): {
  dom: Set<number>[];
  steps: { block: number; dom: Set<number>; round: number }[];
} {
  const n = blocks.length;
  const preds = blocks.map((b) => blocks.filter((p) => p.succ.includes(b.id)).map((p) => p.id));
  const all = () => new Set(blocks.map((b) => b.id));
  const dom = blocks.map((b) => (b.id === 0 ? new Set([0]) : all()));
  const steps: { block: number; dom: Set<number>; round: number }[] = [];
  for (let changed = true, round = 1; changed; round++) {
    changed = false;
    for (let b = 1; b < n; b++) {
      const ps = preds[b].map((p) => dom[p]);
      const meet = ps.length ? [...ps[0]].filter((x) => ps.every((s) => s.has(x))) : [];
      const next = new Set([b, ...meet]);
      if (next.size !== dom[b].size) {
        dom[b] = next;
        changed = true;
        steps.push({ block: b, dom: new Set(next), round });
      }
    }
  }
  return { dom, steps };
}

/** Immediate dominator: the strict dominator that every other strict dominator dominates. */
export function idoms(dom: readonly Set<number>[]): number[] {
  return dom.map((d, b) => {
    if (b === 0) return -1;
    const strict = [...d].filter((x) => x !== b);
    return strict.find((c) => strict.every((o) => dom[c].has(o))) ?? -1;
  });
}

/** Dominance frontiers (Cooper, Harvey, Kennedy). */
export function frontiers(blocks: readonly Block[], idom: readonly number[]): Set<number>[] {
  const df = blocks.map(() => new Set<number>());
  const preds = blocks.map((b) => blocks.filter((p) => p.succ.includes(b.id)).map((p) => p.id));
  blocks.forEach((b) => {
    if (preds[b.id].length < 2) return;
    for (const p of preds[b.id]) {
      let r = p;
      while (r !== idom[b.id] && r >= 0) {
        df[r].add(b.id);
        r = idom[r];
      }
    }
  });
  return df;
}

const setText = (s: Iterable<number>) =>
  [...s]
    .sort((a, b) => a - b)
    .map(blockName)
    .join(' ') || '–';

export const SSA_FORM: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'ssa-form',
  legend: [
    { state: 'active', label: 'Current block' },
    { state: 'new', label: 'Just changed or added' },
    { state: 'found', label: 'Final' },
  ],
  help:
    PROGRAM_HELP +
    ' The program is turned into three-address code and basic blocks first; temporaries (t1, t2…) are already assigned once and keep their names.',
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'If and else', values: { program: oneLineProgram(SAMPLE_PROGRAMS[1]) } },
    { label: 'Factorial loop', values: { program: oneLineProgram(SAMPLE_PROGRAMS[0]) } },
  ],
  code: () => [
    'dominators: dom(entry) = {entry}; dom(B) = {B} ∪ ⋂ dom(P) over predecessors P, until stable',
    'idom(B): the closest strict dominator – its parent in the dominator tree',
    'DF(X): the join blocks where the dominance of X ends',
    'each variable: a φ in DF of every block that assigns it (a new φ is an assignment too)',
    'rename along the dominator tree: every assignment makes a new version x₁, x₂, …',
    '  every use reads the newest version; φ operands are filled in from each predecessor',
    'done: every name is assigned exactly once',
  ],
  random: (rand) => ({
    program: oneLineProgram([PROGRAM, ...SAMPLE_PROGRAMS][Math.floor(rand() * 5)]),
  }),
  run: (v) => {
    const code = genTac(parseProgram(v['program']));
    const blocks = basicBlocks(code);
    const n = blocks.length;
    const { dom: finalDom, steps } = dominators(blocks);
    const idom = idoms(finalDom);
    const df = frontiers(blocks, idom);
    const preds = blocks.map((b) => blocks.filter((p) => p.succ.includes(b.id)).map((p) => p.id));

    const dom = blocks.map((b) => (b.id === 0 ? new Set([0]) : new Set(blocks.map((x) => x.id))));
    let showIdom = false;
    let showDf = false;
    const phis = blocks.map(() => new Map<string, string[]>());
    const phiTarget = blocks.map(() => new Map<string, string>());
    let focus = -1;
    let freshCol = -1;
    let ssa: string[] | null = null;
    let freshLine = -1;

    const t = new SceneTracer(() => ({
      chips: [{ label: 'φ functions', value: phis.reduce((s, m) => s + m.size, 0) }],
      panels: [
        cfgPanel(
          'control-flow graph',
          blocks,
          () => true,
          (b) => (b === focus ? 'active' : undefined),
          undefined,
          undefined,
          (b) =>
            phis[b.id].size
              ? `φ ${[...phis[b.id].keys()].join(' ')}`
              : b.to - b.from === 1
                ? `${b.from}`
                : `${b.from}–${b.to - 1}`,
        ),
        matrixPanel(
          'dominance',
          blocks.map((b) => [
            setText(dom[b.id]),
            showIdom ? (idom[b.id] >= 0 ? blockName(idom[b.id]) : '–') : '',
            showDf ? setText(df[b.id]) : '',
            [...phis[b.id].keys()].join(' ') || (showDf ? '–' : ''),
          ]),
          (r, c) => (r === focus && c === freshCol ? 'new' : r === focus ? 'active' : undefined),
          {
            rows: blocks.map((b) => blockName(b.id)),
            cols: ['dominators', 'idom', 'frontier', 'φ for'],
            cellSize: 92,
          },
        ),
        ...(ssa
          ? [
              codePanel(
                'SSA form',
                ssa,
                (i) => (i === freshLine ? 'new' : undefined),
                ssa.map(() => ''),
                220,
              ),
            ]
          : []),
      ],
    }));
    const vars = () => ({ block: focus >= 0 ? blockName(focus) : '–' });

    t.snap(
      'Goal: rewrite the code in static single assignment (SSA) form, where every variable is assigned exactly once – x becomes x₁, x₂, … Where control flow joins and different versions meet, a φ function picks the right one. Many optimisations become simple on SSA. To know where joins matter, we first need dominators.',
      -1,
      vars(),
    );
    focus = 0;
    freshCol = 0;
    t.snap(
      `${blockName(0)} is the entry: only it dominates itself. Every other block starts with "all blocks" and shrinks.`,
      0,
      vars(),
    );
    for (const s of steps) {
      focus = s.block;
      dom[s.block] = s.dom;
      const ps = preds[s.block].map(blockName).join(', ');
      t.snap(
        `Round ${s.round}, ${blockName(s.block)}: every path to it passes its predecessors ${ps}, so dom = {${blockName(s.block)}} ∪ what all of them share = ${setText(s.dom)}.`,
        0,
        vars(),
      );
    }
    focus = -1;
    showIdom = true;
    freshCol = 1;
    t.snap(
      `The sets are stable. The immediate dominator of each block is its closest strict dominator: ${blocks
        .slice(1)
        .map((b) => `${blockName(b.id)} ← ${blockName(idom[b.id])}`)
        .join(', ')}.`,
      1,
      vars(),
    );
    showDf = true;
    freshCol = 2;
    for (const b of blocks) {
      if (!df[b.id].size) continue;
      focus = b.id;
      t.snap(
        `DF(${blockName(b.id)}) = ${setText(df[b.id])}: ${blockName(b.id)} reaches ${[...df[b.id]].length === 1 ? 'that join' : 'those joins'} but does not dominate ${[...df[b.id]].length === 1 ? 'it' : 'them'} – other paths arrive there too. A value set in ${blockName(b.id)} may meet another version there.`,
        2,
        vars(),
      );
    }
    // φ placement
    const variables = [...new Set(code.map(defOf).filter((d): d is string => !!d && !isTemp(d)))];
    freshCol = 3;
    for (const x of variables) {
      const defBlocks = blocks
        .filter((b) => code.slice(b.from, b.to).some((c) => defOf(c) === x))
        .map((b) => b.id);
      const work = [...defBlocks];
      const seen = new Set(defBlocks);
      while (work.length) {
        const d = work.pop()!;
        for (const y of df[d]) {
          if (phis[y].has(x)) continue;
          phis[y].set(
            x,
            preds[y].map(() => '?'),
          );
          focus = y;
          t.snap(
            `${x} is assigned in ${blockName(d)}, and ${blockName(y)} is in DF(${blockName(d)}): place ${x} = φ(${preds[y].map(blockName).join(', ')}) at the top of ${blockName(y)}.`,
            3,
            vars(),
          );
          if (!seen.has(y)) {
            seen.add(y);
            work.push(y);
          }
        }
      }
    }
    // renaming along the dominator tree
    focus = -1;
    const counter = new Map<string, number>();
    const stacks = new Map<string, string[]>();
    const top = (x: string) =>
      isTemp(x) || /^-?\d+$/.test(x) ? x : (stacks.get(x)?.at(-1) ?? version(x, 0));
    const fresh = (x: string) => {
      if (isTemp(x)) return x;
      const k = (counter.get(x) ?? 0) + 1;
      counter.set(x, k);
      const name = version(x, k);
      stacks.set(x, [...(stacks.get(x) ?? []), name]);
      return name;
    };
    const renamed: string[][] = blocks.map(() => []);
    const rewrite = (c: Instr): Instr => {
      const u = (a: string) => top(a);
      const r: Instr =
        c.op === 'bin'
          ? { ...c, a: u(c.a), b: u(c.b) }
          : c.op === 'copy' || c.op === 'un' || c.op === 'print' || c.op === 'iffalse'
            ? { ...c, a: u(c.a) }
            : c;
      return 'dst' in r ? { ...r, dst: fresh(r.dst) } : r;
    };
    const listing = () =>
      blocks.flatMap((b) => [
        `${blockName(b.id)}:`,
        ...[...phis[b.id]].map(
          ([x, args]) => `  ${phiTarget[b.id].get(x) ?? x} = φ(${args.join(', ')})`,
        ),
        ...(renamed[b.id].length ? renamed[b.id] : code.slice(b.from, b.to).map(instrText)).map(
          (s) => `  ${s}`,
        ),
      ]);
    const children = blocks.map((b) => blocks.filter((c) => idom[c.id] === b.id).map((c) => c.id));
    const visit = (b: number) => {
      const pushed: string[] = [];
      for (const x of phis[b].keys()) {
        phiTarget[b].set(x, fresh(x));
        pushed.push(x);
      }
      renamed[b] = code
        .slice(blocks[b].from, blocks[b].to)
        .map((c) => {
          const d = defOf(c);
          if (d && !isTemp(d)) pushed.push(d);
          return instrText(rewrite(c));
        })
        .filter((s) => !s.endsWith(':'));
      for (const s of blocks[b].succ) {
        const k = preds[s].indexOf(b);
        for (const [x, args] of phis[s]) args[k] = top(x);
      }
      focus = b;
      ssa = listing();
      freshLine = ssa.indexOf(`${blockName(b)}:`);
      t.snap(
        `Rename in ${blockName(b)}${idom[b] >= 0 ? ` (child of ${blockName(idom[b])} in the dominator tree)` : ''}: new versions for its assignments${phis[b].size ? ' and φs' : ''}, newest versions for its uses${
          blocks[b].succ.some((s) => phis[s].size)
            ? `; fill in the φ operands of ${blocks[b].succ
                .filter((s) => phis[s].size)
                .map(blockName)
                .join(', ')}`
            : ''
        }.`,
        phis[b].size || blocks[b].succ.some((s) => phis[s].size) ? 5 : 4,
        vars(),
      );
      children[b].forEach(visit);
      for (const x of pushed) stacks.get(x)!.pop();
    };
    visit(0);
    focus = -1;
    freshLine = -1;
    ssa = listing();
    const count = phis.reduce((s, m) => s + m.size, 0);
    return t.finish(
      `Done: every variable is assigned exactly once, with ${plural(count, 'φ function')} where versions meet. ${n} blocks, ${plural(
        [...counter.values()].reduce((a, b) => a + b, 0),
        'version',
      )}.`,
      6,
      { 'φ functions': count, versions: [...counter.values()].reduce((a, b) => a + b, 0) },
    );
  },
};
