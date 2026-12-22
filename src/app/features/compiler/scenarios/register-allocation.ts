import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  SceneTracer,
  cellsPanel,
  graphPanel,
  matrixPanel,
  plural,
} from '../../../ui/scene-view/scene';
import { liveAfter, liveness } from './liveness-analysis';
import { SAMPLE_PROGRAMS, oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, programField } from './program-view';
import { Instr, basicBlocks, defOf, genTac, instrText, usesOf } from './tac';

const PROGRAM =
  'let a = 4;\nlet b = 7;\nlet c = a + b;\nlet d = c * a;\nlet e = d - b;\nlet f = e + c;\nprint f * d;';

export interface Interference {
  readonly names: string[];
  readonly edges: [string, string][];
  readonly adj: Map<string, Set<string>>;
}

/** Two values interfere when one is written while the other is still live. */
export function interference(code: readonly Instr[]): Interference {
  const blocks = basicBlocks(code);
  const after = liveAfter(code, blocks, liveness(code, blocks));
  const names = [
    ...new Set(
      code.flatMap((c) => [...usesOf(c), defOf(c) ?? '']).filter((x) => x && !/^-?\d+$/.test(x)),
    ),
  ];
  const adj = new Map(names.map((n) => [n, new Set<string>()]));
  code.forEach((c, i) => {
    const d = defOf(c);
    if (!d) return;
    for (const x of after[i]) {
      if (x === d || (c.op === 'copy' && x === c.a)) continue;
      adj.get(d)!.add(x);
      adj.get(x)!.add(d);
    }
  });
  const edges: [string, string][] = [];
  for (const [a, set] of adj) for (const b of set) if (a < b) edges.push([a, b]);
  return { names, edges, adj };
}

/** Chaitin–Briggs: simplify, optimistic spill, select. */
export function colour(
  g: Interference,
  k: number,
): { reg: Map<string, number>; spilled: string[]; order: { name: string; spill: boolean }[] } {
  const left = new Set(g.names);
  const degree = (n: string) => [...g.adj.get(n)!].filter((m) => left.has(m)).length;
  const order: { name: string; spill: boolean }[] = [];
  while (left.size) {
    const sorted = [...left].sort((a, b) => degree(a) - degree(b) || a.localeCompare(b));
    const easy = sorted.find((n) => degree(n) < k);
    const name = easy ?? sorted.at(-1)!;
    order.push({ name, spill: !easy });
    left.delete(name);
  }
  const reg = new Map<string, number>();
  const spilled: string[] = [];
  for (const { name } of [...order].reverse()) {
    const taken = new Set(
      [...g.adj.get(name)!].map((m) => reg.get(m)).filter((r) => r !== undefined),
    );
    const free = Array.from({ length: k }, (_, r) => r).find((r) => !taken.has(r));
    if (free === undefined) spilled.push(name);
    else reg.set(name, free);
  }
  return { reg, spilled, order };
}

const R = (r: number) => `R${r + 1}`;

export const REGISTER_ALLOCATION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'register-allocation',
  legend: [
    { state: 'active', label: 'Current value' },
    { state: 'muted', label: 'Taken off the graph (on the stack)' },
    { state: 'found', label: 'Has a register' },
    { state: 'removed', label: 'Spilled to memory' },
  ],
  help:
    PROGRAM_HELP +
    ' The program is turned into three-address code; every variable and temporary is a value that wants a register.',
  fields: [
    {
      id: 'k',
      label: 'Registers',
      kind: 'choice',
      default: '3',
      options: [
        { id: '2', label: '2' },
        { id: '3', label: '3' },
        { id: '4', label: '4' },
      ],
    },
    programField(PROGRAM),
  ],
  examples: [
    { label: 'Only 2 registers', values: { k: '2' } },
    { label: 'Factorial loop', values: { program: oneLineProgram(SAMPLE_PROGRAMS[0]) } },
    {
      label: 'Sum of squares, 2 registers',
      values: { k: '2', program: oneLineProgram(SAMPLE_PROGRAMS[3]) },
    },
  ],
  code: () => [
    'liveness: which values are live after every instruction',
    'interference graph: an edge when one value is written while the other is live',
    'simplify: take off a node with fewer than k neighbours and push it',
    '  none left? push the one with most neighbours as a possible spill',
    'select: pop nodes, give each a register its neighbours do not use',
    '  no register free: spill it to memory',
    'done',
  ],
  random: (rand) => ({
    k: String(2 + Math.floor(rand() * 3)),
    program: oneLineProgram([PROGRAM, ...SAMPLE_PROGRAMS][Math.floor(rand() * 5)]),
  }),
  run: (v) => {
    const k = Number(v['k']);
    const code = genTac(parseProgram(v['program']));
    const g = interference(code);
    const n = g.names.length;
    const at = new Map(
      g.names.map((name, i) => {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        const r = 40 + 14 * n;
        return [name, { x: Math.round(r * Math.cos(a)), y: Math.round(r * Math.sin(a)) }];
      }),
    );
    const blocks = basicBlocks(code);
    const after = liveAfter(code, blocks, liveness(code, blocks));

    const shown = new Set<string>();
    const eid = (a: string, b: string) => (a < b ? `${a}-${b}` : `${b}-${a}`);
    let line = -1;
    let focus = '';
    const removed = new Set<string>();
    const stack: string[] = [];
    const reg = new Map<string, number>();
    const spilled = new Set<string>();
    const look = (name: string): VisualState | undefined =>
      name === focus
        ? 'active'
        : spilled.has(name)
          ? 'removed'
          : reg.has(name)
            ? 'found'
            : removed.has(name)
              ? 'muted'
              : undefined;

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'registers', value: k },
        { label: 'spilled', value: spilled.size },
      ],
      panels: [
        matrixPanel(
          'code and liveness',
          code.map((c, i) => [instrText(c), [...after[i]].sort().join(' ') || '–']),
          (r) => (r === line ? 'active' : undefined),
          {
            rows: code.map((_, i) => String(i)),
            cols: ['instruction', 'live after'],
            cellSize: 120,
          },
        ),
        graphPanel(
          'interference graph',
          g.names.map((name) => ({
            id: name,
            ...at.get(name)!,
            label: name,
            state: look(name),
            badge: reg.has(name) ? R(reg.get(name)!) : spilled.has(name) ? 'mem' : undefined,
          })),
          g.edges
            .filter(([a, b]) => shown.has(eid(a, b)))
            .map(([a, b]) => ({
              id: `${a}-${b}`,
              from: a,
              to: b,
              state: removed.has(a) || removed.has(b) ? 'muted' : undefined,
            })),
        ),
        cellsPanel(
          'stack',
          stack,
          Object.fromEntries(stack.map((_, i) => [i, i === stack.length - 1 ? 'active' : 'muted'])),
        ),
      ],
    }));
    const vars = () => ({ k, stack: stack.join(' ') || '–' });

    t.snap(
      `Goal: keep ${plural(n, 'value')} in only ${k} processor registers. Two values that are live at the same time cannot share a register. That makes it a graph-colouring problem: values are nodes, conflicts are edges, registers are colours.`,
      -1,
      vars(),
    );
    t.snap(
      'First, liveness: the values that are still needed after each instruction (see Liveness Analysis).',
      0,
      vars(),
    );
    code.forEach((c, i) => {
      const d = defOf(c);
      if (!d) return;
      const others = [...after[i]].filter((x) => x !== d && !(c.op === 'copy' && x === c.a));
      const fresh = others.filter((x) => !shown.has(eid(d, x)));
      if (!fresh.length) return;
      fresh.forEach((x) => shown.add(eid(d, x)));
      line = i;
      focus = d;
      t.snap(
        `${instrText(c)} writes ${d} while ${others.join(', ')} ${others.length > 1 ? 'are' : 'is'} live: ${d} conflicts with ${others.length > 1 ? 'them' : 'it'}.`,
        1,
        vars(),
      );
    });
    line = -1;
    focus = '';
    const deg = (name: string) => [...g.adj.get(name)!].filter((m) => !removed.has(m)).length;
    const result = colour(g, k);
    for (const { name, spill } of result.order) {
      focus = name;
      const d = deg(name);
      t.snap(
        spill
          ? `Every node left has ${k} or more neighbours. Pick ${name} (${plural(d, 'neighbour')}) as a possible spill and push it – it may still get lucky.`
          : `${name} has ${plural(d, 'neighbour')}, fewer than ${k}: whatever they get, a register will be left for it. Take it off and push it.`,
        spill ? 3 : 2,
        vars(),
      );
      removed.add(name);
      stack.push(name);
    }
    focus = '';
    t.snap('The graph is empty. Now pop the nodes in reverse order and colour them.', 4, vars());
    while (stack.length) {
      const name = stack.pop()!;
      focus = name;
      removed.delete(name);
      const taken = [...g.adj.get(name)!].filter((m) => reg.has(m)).map((m) => R(reg.get(m)!));
      if (result.reg.has(name)) {
        reg.set(name, result.reg.get(name)!);
        t.snap(
          `Pop ${name}. ${taken.length ? `Its neighbours use ${[...new Set(taken)].sort().join(', ')}` : 'No neighbour has a register yet'}, so it gets ${R(reg.get(name)!)}.`,
          4,
          vars(),
        );
      } else {
        spilled.add(name);
        t.snap(
          `Pop ${name}. Its neighbours already use all ${k} registers: spill ${name} – it lives in memory and is loaded when needed.`,
          5,
          vars(),
        );
      }
    }
    focus = '';
    return t.finish(
      spilled.size
        ? `${plural(reg.size, 'value')} share ${k} registers; ${[...spilled].join(', ')} ${spilled.size > 1 ? 'are' : 'is'} spilled. A real compiler would add loads and stores and try again.`
        : `All ${plural(n, 'value')} fit in ${k} registers, using ${new Set(reg.values()).size}. Values that are never live together share a register.`,
      6,
      { spilled: spilled.size, used: new Set(reg.values()).size },
    );
  },
};
