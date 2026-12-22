import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, treePanel, plural } from '../../../ui/scene-view/scene';
import { Expr, parseProgram } from './mini';
import { codePanel } from './program-view';

/** The tree to cover: the expression under a store into a variable. */
export type INode =
  { readonly k: 'store'; readonly name: string; readonly e: Expr; readonly id: number } | Expr;

interface Tile {
  readonly name: string;
  /** Nodes it covers and subtrees left for other tiles; null when it does not fit. */
  readonly match: (
    n: INode,
  ) => { covers: INode[]; holes: Expr[]; emit: (rs: string[], rd: string) => string } | null;
}

const OPS: Readonly<Record<string, string>> = {
  '+': 'ADD',
  '-': 'SUB',
  '*': 'MUL',
  '/': 'DIV',
  '%': 'REM',
  '<': 'SLT',
  '>': 'SGT',
  '<=': 'SLE',
  '>=': 'SGE',
  '==': 'SEQ',
  '!=': 'SNE',
  '&&': 'AND',
  '||': 'OR',
};
const isNum = (e: Expr): e is Extract<Expr, { k: 'num' }> => e.k === 'num';
const pow2 = (n: number) => n > 1 && (n & (n - 1)) === 0;

/** Largest tiles first: maximal munch takes the first that fits. */
export const TILES: readonly Tile[] = [
  {
    name: 'ADDM',
    match: (n) =>
      n.k === 'store' &&
      n.e.k === 'bin' &&
      n.e.op === '+' &&
      n.e.l.k === 'var' &&
      n.e.l.name === n.name &&
      isNum(n.e.r)
        ? {
            covers: [n, n.e, n.e.l, n.e.r],
            holes: [],
            emit: () => `ADDM ${n.name}, ${(n.e as { r: { v: number } }).r.v}`,
          }
        : null,
  },
  {
    name: 'SW',
    match: (n) =>
      n.k === 'store' ? { covers: [n], holes: [n.e], emit: ([r]) => `SW ${r}, ${n.name}` } : null,
  },
  {
    name: 'SLLI',
    match: (n) =>
      n.k === 'bin' && n.op === '*' && isNum(n.r) && pow2(n.r.v)
        ? {
            covers: [n, n.r],
            holes: [n.l],
            emit: ([r], d) => `SLLI ${d}, ${r}, ${Math.log2((n.r as { v: number }).v)}`,
          }
        : null,
  },
  {
    name: 'ADDI',
    match: (n) => {
      if (n.k !== 'bin' || (n.op !== '+' && n.op !== '-')) return null;
      if (isNum(n.r)) {
        const c = n.op === '+' ? n.r.v : -n.r.v;
        return { covers: [n, n.r], holes: [n.l], emit: ([r], d) => `ADDI ${d}, ${r}, ${c}` };
      }
      if (n.op === '+' && isNum(n.l)) {
        const c = n.l.v;
        return { covers: [n, n.l], holes: [n.r], emit: ([r], d) => `ADDI ${d}, ${r}, ${c}` };
      }
      return null;
    },
  },
  {
    name: 'op',
    match: (n) =>
      n.k === 'bin'
        ? { covers: [n], holes: [n.l, n.r], emit: ([a, b], d) => `${OPS[n.op]} ${d}, ${a}, ${b}` }
        : n.k === 'un'
          ? {
              covers: [n],
              holes: [n.e],
              emit: ([a], d) => `${n.op === '-' ? 'NEG' : 'NOT'} ${d}, ${a}`,
            }
          : null,
  },
  {
    name: 'LI',
    match: (n) =>
      n.k === 'num' || n.k === 'bool'
        ? {
            covers: [n],
            holes: [],
            emit: (_, d) => `LI ${d}, ${n.k === 'num' ? n.v : n.v ? 1 : 0}`,
          }
        : null,
  },
  {
    name: 'LW',
    match: (n) =>
      n.k === 'var' ? { covers: [n], holes: [], emit: (_, d) => `LW ${d}, ${n.name}` } : null,
  },
];

/** The small tiles only: one instruction for every node. */
const SMALL = new Set(['SW', 'op', 'LI', 'LW']);

export function readStore(text: string | undefined): INode {
  const src = (text ?? '').trim();
  const prog = parseProgram(!src || src.endsWith(';') ? src : `${src};`);
  const s = prog[0];
  if (prog.length !== 1 || (s.k !== 'let' && s.k !== 'set'))
    throw new InputError('Write one assignment, such as x = x + a * 4.');
  return { k: 'store', name: s.name, e: s.e, id: -1 };
}

export function select(root: INode, munch: boolean): { code: string[]; tiles: number } {
  const code: string[] = [];
  let reg = 0;
  const visit = (n: INode): string => {
    const m = TILES.filter((t) => munch || SMALL.has(t.name))
      .map((t) => t.match(n))
      .find((x) => x)!;
    const rs = m.holes.map(visit);
    const rd = n.k === 'store' ? '' : `r${++reg}`;
    code.push(m.emit(rs, rd));
    return rd;
  };
  visit(root);
  return { code, tiles: code.length };
}

const kids = (n: INode): Expr[] =>
  n.k === 'store' ? [n.e] : n.k === 'bin' ? [n.l, n.r] : n.k === 'un' ? [n.e] : [];
const label = (n: INode) =>
  n.k === 'store'
    ? `${n.name} =`
    : n.k === 'num'
      ? String(n.v)
      : n.k === 'bool'
        ? String(n.v)
        : n.k === 'var'
          ? n.name
          : n.op;

const TONES: readonly VisualState[] = ['found', 'visited', 'path', 'sorted', 'frontier', 'pivot'];

export const INSTRUCTION_SELECTION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'instruction-selection',
  legend: [
    { state: 'active', label: 'Tile being placed' },
    { state: 'compare', label: 'Left for other tiles' },
    { state: 'found', label: 'Covered (colours mark tiles)' },
  ],
  help: 'One assignment, such as y = x * 8 + (a - 3). The machine has ADD/SUB/MUL…, ADDI (add a constant), SLLI (shift = multiply by a power of 2), LI, LW, SW and ADDM (add a constant to memory).',
  fields: [
    {
      id: 'mode',
      label: 'Tiles',
      kind: 'choice',
      default: 'munch',
      options: [
        { id: 'munch', label: 'Maximal munch' },
        { id: 'naive', label: 'One per node' },
      ],
    },
    { id: 'program', label: 'Assignment', kind: 'text', default: 'y = x * 8 + (a - 3) * b' },
  ],
  examples: [
    { label: 'Same, one tile per node', values: { mode: 'naive' } },
    { label: 'Counter in memory', values: { program: 'count = count + 1' } },
    { label: 'Address arithmetic', values: { program: 'p = base + i * 4 + 12' } },
  ],
  code: () => [
    'maximal munch: start at the root',
    'try the tiles from largest to smallest; take the first that fits here',
    'the subtrees the tile does not cover are covered the same way (recursion)',
    'emit the tile’s instruction after its subtrees: operands are in registers by then',
    'done: every node is covered by exactly one tile',
  ],
  random: (rand) => ({
    program: [
      'y = x * 8 + (a - 3) * b',
      'count = count + 1',
      'p = base + i * 4 + 12',
      'z = (a + 1) * (b - 2) / 4',
      'n = -m * 2 + 7',
    ][Math.floor(rand() * 5)],
    mode: rand() < 0.5 ? 'munch' : 'naive',
  }),
  run: (v) => {
    const root = readStore(v['program']);
    const munch = v['mode'] !== 'naive';
    const owner = new Map<number, number>();
    const code: string[] = [];
    let current: number[] = [];
    let holes: number[] = [];
    let line = -1;
    let reg = 0;

    const t = new SceneTracer(() => ({
      chips: [{ label: 'instructions', value: code.length }],
      panels: [
        treePanel<INode>(
          'expression tree',
          root,
          kids,
          (n) => ({
            id: n.id,
            label: label(n),
            shape: n.k === 'store' ? 'rect' : undefined,
            state: current.includes(n.id)
              ? 'active'
              : holes.includes(n.id)
                ? 'compare'
                : owner.has(n.id)
                  ? TONES[owner.get(n.id)! % TONES.length]
                  : undefined,
            badge: owner.has(n.id) ? `T${owner.get(n.id)! + 1}` : undefined,
          }),
          { xGap: 60 },
        ),
        codePanel(
          'machine code',
          code.length ? code : ['–'],
          (i) => (i === line ? 'new' : undefined),
          code.length ? code.map((_, i) => `T${i + 1}`) : ['–'],
          150,
        ),
      ],
    }));
    const vars = () => ({ instructions: code.length });

    t.snap(
      munch
        ? 'Goal: turn the tree into machine instructions. Each instruction covers a pattern of nodes – a tile. Maximal munch starts at the root and always takes the largest tile that fits, so fewer, bigger instructions do the work.'
        : 'Goal: turn the tree into machine instructions. Here every node gets its own instruction – the simplest way, and a baseline to compare maximal munch with.',
      -1,
      vars(),
    );
    const visit = (n: INode): string => {
      const options = TILES.filter((tl) => munch || SMALL.has(tl.name));
      const tile = options.find((tl) => tl.match(n))!;
      const m = tile.match(n)!;
      current = m.covers.map((c) => c.id);
      holes = m.holes.map((h) => h.id);
      line = -1;
      const bigger = options.slice(0, options.indexOf(tile)).filter((tl) => tl.name !== 'op');
      t.snap(
        `At ${label(n)}: ${munch && bigger.length ? `${bigger.map((b) => b.name).join(', ')} ${bigger.length > 1 ? 'do' : 'does'} not fit, ` : ''}${tile.name === 'op' ? 'a plain register operation' : tile.name} fits, covering ${plural(m.covers.length, 'node')}.${m.holes.length ? ` ${plural(m.holes.length, 'subtree')} ${m.holes.length > 1 ? 'are' : 'is'} left for other tiles.` : ''}`,
        1,
        vars(),
      );
      const rs = m.holes.map(visit);
      const rd = n.k === 'store' ? '' : `r${++reg}`;
      const index = code.length;
      code.push(m.emit(rs, rd));
      m.covers.forEach((c) => owner.set(c.id, index));
      current = [];
      holes = [];
      line = index;
      t.snap(
        `Emit ${code[index]}${rd ? ` – the value of this part is now in ${rd}` : ''}${rs.length ? `; it reads ${rs.join(' and ')} from the tiles below` : ''}.`,
        rs.length ? 3 : 2,
        vars(),
      );
      return rd;
    };
    visit(root);
    line = -1;
    const nodes = owner.size;
    return t.finish(
      `${plural(nodes, 'node')} covered by ${plural(code.length, 'instruction')}.${munch ? '' : ' Try maximal munch to see bigger tiles save instructions.'} Maximal munch is fast and good; finding the cheapest cover needs dynamic programming over the tree.`,
      4,
      { instructions: code.length, nodes },
    );
  },
};
