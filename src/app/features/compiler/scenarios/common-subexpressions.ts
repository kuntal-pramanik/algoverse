import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { oneLineProgram, parseProgram } from './mini';
import { PROGRAM_HELP, codePanel, programField } from './program-view';
import { Instr, basicBlocks, genTac, instrText, runTac } from './tac';

const PROGRAM =
  'let b = 3;\nlet c = 5;\nlet a = b + c;\nlet d = c + b;\nlet e = (b + c) * (b - c);\nb = 7;\nlet f = b + c;\nprint a + d + e + f;';
const SAMPLES = [
  PROGRAM,
  'let x = 4;\nlet y = 9;\nlet p = x * y + 1;\nlet q = x * y - 1;\nprint p * q;',
  'let r = 2;\nlet area = 3 * r * r;\nlet ring = 3 * r * r - 3;\nprint area + ring;',
  'let i = 0;\nwhile (i < 3) {\n  let u = i * 4 + 1;\n  let w = i * 4 + 2;\n  print u + w;\n  i = i + 1;\n}',
];

const COMMUTATIVE = ['+', '*', '==', '!=', '&&', '||'];

export const COMMON_SUBEXPRESSIONS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'common-subexpressions',
  legend: [
    { state: 'active', label: 'Current instruction' },
    { state: 'found', label: 'Already computed: reused' },
    { state: 'new', label: 'New value number' },
    { state: 'muted', label: 'Stale: its variable changed' },
  ],
  help: PROGRAM_HELP + ' The search works inside each basic block (local value numbering).',
  fields: [programField(PROGRAM)],
  examples: [
    { label: 'x * y twice', values: { program: oneLineProgram(SAMPLES[1]) } },
    { label: '3 * r * r twice', values: { program: oneLineProgram(SAMPLES[2]) } },
    { label: 'Inside a loop', values: { program: oneLineProgram(SAMPLES[3]) } },
  ],
  code: () => [
    'every value gets a number (VN): the same number means surely the same value',
    'x = y: x gets the number of y',
    'x = a op b: look up the key (VN(a) op VN(b)); for + and * the two numbers in sorted order',
    '  found, and the variable that holds it still has that number: x = that variable',
    '  not found: x gets a new number; remember the key and where its value is',
    'a new basic block: forget everything – another path may arrive here',
    'done',
  ],
  random: (rand) => ({ program: oneLineProgram(SAMPLES[Math.floor(rand() * SAMPLES.length)]) }),
  run: (v) => {
    const original = genTac(parseProgram(v['program']));
    const code: Instr[] = [...original];
    const blocks = basicBlocks(code);
    let vn = new Map<string, number>();
    let exprs = new Map<string, { vn: number; holder: string }>();
    let next = 1;
    let at = -1;
    let hitKey = '';
    let freshKey = '';
    let reused = 0;
    const isStale = (e: { vn: number; holder: string }) => vn.get(e.holder) !== e.vn;

    const t = new SceneTracer(() => {
      const names = [...vn.keys()];
      const keys = [...exprs.keys()];
      return {
        chips: [{ label: 'reused', value: reused }],
        panels: [
          codePanel('three-address code', code.map(instrText), (i) =>
            i === at ? (hitKey ? 'found' : 'active') : undefined,
          ),
          matrixPanel(
            'value numbers of names and constants',
            names.length ? names.map((n) => [`v${vn.get(n)}`]) : [['–']],
            () => undefined,
            { rows: names.length ? names : ['–'], cols: ['VN'], cellSize: 52 },
          ),
          matrixPanel(
            'computed expressions',
            keys.length
              ? keys.map((k) => [`v${exprs.get(k)!.vn}`, exprs.get(k)!.holder])
              : [['–', '–']],
            (r) =>
              keys[r] === hitKey
                ? 'found'
                : keys[r] === freshKey
                  ? 'new'
                  : keys[r] && isStale(exprs.get(keys[r])!)
                    ? 'muted'
                    : undefined,
            { rows: keys.length ? keys : ['–'], cols: ['VN', 'held in'], cellSize: 64 },
          ),
        ],
      };
    });
    const vars = () => ({ 'value numbers': next - 1, reused });
    const number = (x: string): number => {
      if (!vn.has(x)) vn.set(x, next++);
      return vn.get(x)!;
    };

    t.snap(
      'Goal: compute every expression only once. Local value numbering gives each value a number; two expressions with the same operator applied to the same numbers must have the same value. If such a value is still in some variable, a copy replaces the second computation.',
      0,
      vars(),
    );
    for (const b of blocks) {
      if (b.id > 0) {
        vn = new Map();
        exprs = new Map();
        at = b.from;
        hitKey = '';
        freshKey = '';
        t.snap(
          `Instruction ${b.from} starts a new basic block. Control may arrive from elsewhere, so the tables are cleared.`,
          5,
          vars(),
        );
      }
      for (let i = b.from; i < b.to; i++) {
        const c = code[i];
        at = i;
        hitKey = '';
        freshKey = '';
        if (c.op === 'copy') {
          vn.set(c.dst, number(c.a));
          t.snap(
            `${instrText(c)}: ${c.dst} now holds the same value as ${c.a}, so it gets v${vn.get(c.dst)}.`,
            1,
            vars(),
          );
          continue;
        }
        if (c.op !== 'bin' && c.op !== 'un') continue;
        const nums = c.op === 'bin' ? [number(c.a), number(c.b)] : [number(c.a)];
        if (c.op === 'bin' && COMMUTATIVE.includes(c.o)) nums.sort((x, y) => x - y);
        const key = c.op === 'bin' ? `v${nums[0]} ${c.o} v${nums[1]}` : `${c.o}v${nums[0]}`;
        const old = exprs.get(key);
        if (old && !isStale(old)) {
          hitKey = key;
          const was = instrText(c);
          code[i] = { op: 'copy', dst: c.dst, a: old.holder };
          vn.set(c.dst, old.vn);
          reused++;
          t.snap(
            `${was}: the key ${key} is already known – ${old.holder} holds v${old.vn}. Replace the calculation by a copy: ${instrText(code[i])}.`,
            3,
            vars(),
          );
          continue;
        }
        const n = next++;
        exprs.set(key, { vn: n, holder: c.dst });
        vn.set(c.dst, n);
        freshKey = key;
        t.snap(
          old
            ? `${instrText(c)}: ${key} was computed before, but ${old.holder} has been changed since, so it is not reusable. New number v${n}.`
            : `${instrText(c)}: the key ${key} is new. ${c.dst} gets v${n}; remember that ${key} is in ${c.dst}.`,
          old ? 4 : 2,
          vars(),
        );
      }
    }
    at = -1;
    hitKey = '';
    freshKey = '';
    const before = runTac(original);
    const after = runTac(code);
    return t.finish(
      reused
        ? `${plural(reused, 'calculation')} replaced by copies. The output is unchanged (${after.output.join(', ') || 'nothing'}); copy propagation and dead-code removal (see Constant Folding) can then delete the copies.`
        : 'No expression is computed twice inside a block: nothing to reuse.',
      6,
      {
        reused,
        output: after.output.join(' '),
        same: before.output.join() === after.output.join(),
      },
    );
  },
};
