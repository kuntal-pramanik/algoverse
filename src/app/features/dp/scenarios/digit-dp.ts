import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

export const DIGIT_DP: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'digit-dp',
  legend: [
    { state: 'active', label: 'Being filled / current digit' },
    { state: 'compare', label: 'Cells added up' },
    { state: 'found', label: 'Counted' },
    { state: 'visited', label: 'Digit fixed as in N' },
  ],
  fields: [
    { id: 'n', label: 'Upper limit N', kind: 'number', default: '352', min: 1, max: 99999 },
    { id: 'sum', label: 'Digit sum S', kind: 'number', default: '7', min: 0, max: 20 },
  ],
  help: 'Counts how many numbers from 0 to N have the digit sum S.',
  code: () => [
    'ways[0][0] ← 1',
    'ways[p][s] ← Σ ways[p − 1][s − d] for d = 0 … 9',
    'left ← S; walk over the digits of N',
    '  for each smaller digit d < N[i]',
    '    count += ways[digits after i][left − d]   ▸ rest is free',
    '  left ← left − N[i]; stop if negative',
    'if left = 0: N itself counts too',
  ],
  random: (rand) => ({ n: String(randomInt(rand, 50, 5000)), sum: String(randomInt(rand, 3, 14)) }),
  run: (v) => {
    const N = parseOneInt(v['n'], 'N', 1, 99999);
    const S = parseOneInt(v['sum'], 'the digit sum', 0, 20);
    const digits = [...String(N)].map(Number);
    const free = digits.length - 1;
    const ways: (number | '')[][] = Array.from({ length: free + 1 }, () =>
      new Array<number | ''>(S + 1).fill(''),
    );
    let marks: Record<string, VisualState> = {};
    let digitMarks: Record<number, VisualState | undefined> = {};
    let count = 0;
    let prefix = '';
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'count', value: count },
        { label: 'prefix', value: prefix || '–' },
      ],
      panels: [
        cellsPanel('digits of N', digits, digitMarks),
        matrixPanel(
          'ways[p][s] – strings of p free digits with sum s',
          ways.map((r) => [...r]),
          (p, s) => marks[`${p},${s}`],
          {
            rows: ways.map((_, p) => `p=${p}`),
            cols: Array.from({ length: S + 1 }, (_, s) => String(s)),
            cellSize: 42,
          },
        ),
      ],
    }));
    t.snap(
      `Goal: how many numbers from 0 to ${N} have digit sum ${S}? Instead of checking them all, build numbers digit by digit. Once a digit is smaller than the one in ${N}, all later digits are free – and free digits can be counted in advance.`,
      -1,
      { N, S },
    );
    for (let s = 0; s <= S; s++) ways[0][s] = s === 0 ? 1 : 0;
    t.snap('With no digits left, only the sum 0 is possible – in exactly one way.', 0);
    for (let p = 1; p <= free; p++)
      for (let s = 0; s <= S; s++) {
        let w = 0;
        marks = { [`${p},${s}`]: 'active' };
        for (let d = 0; d <= Math.min(9, s); d++) {
          w += ways[p - 1][s - d] as number;
          marks[`${p - 1},${s - d}`] = 'compare';
        }
        ways[p][s] = w;
        t.snap(
          `${plural(p, 'free digit')} with sum ${s}: try d = 0 … ${Math.min(9, s)} for the first one and add up the row above → ${w}.`,
          1,
          { p, s, ways: w },
        );
      }
    let left = S;
    let alive = true;
    for (let i = 0; i < digits.length && alive; i++) {
      const rest = free - i;
      const parts: string[] = [];
      marks = {};
      let add = 0;
      for (let d = 0; d < digits[i] && d <= left; d++) {
        const w = ways[rest][left - d] as number;
        marks[`${rest},${left - d}`] = 'found';
        parts.push(`${prefix}${d}${'?'.repeat(rest)}: ${w}`);
        add += w;
      }
      count += add;
      digitMarks = Object.fromEntries(digits.map((_, k) => [k, k < i ? 'visited' : undefined]));
      digitMarks[i] = 'active';
      t.snap(
        parts.length
          ? `Digit ${i + 1} of N is ${digits[i]}. Put a smaller digit there and the rest is free: ${parts.join(', ')}. Add ${add}.`
          : `Digit ${i + 1} of N is ${digits[i]}: no smaller digit fits here, so nothing is added.`,
        4,
        { i, left, added: add, count },
      );
      left -= digits[i];
      prefix += digits[i];
      alive = left >= 0;
      digitMarks = { ...digitMarks, [i]: 'visited' };
      marks = {};
      t.snap(
        alive
          ? `Now keep the digit ${digits[i]} itself: ${plural(left, 'unit')} of digit sum remain.`
          : `Keeping ${digits[i]} would exceed the sum ${S}, so no further number starts with ${prefix}. Stop.`,
        5,
        { left },
      );
    }
    const self = alive && left === 0;
    if (self) count++;
    return t.finish(
      `${self ? `${N} itself has digit sum ${S}, so it counts as well. ` : ''}${plural(count, 'number')} from 0 to ${N} ${count === 1 ? 'has' : 'have'} digit sum ${S} – found with a small table instead of ${N + 1} checks.`,
      6,
      { count },
    );
  },
};
