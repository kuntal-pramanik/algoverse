import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Grammar, isNt, parseGrammar, prodText, sentenceTokens } from './grammar';

export const ENGLISH =
  'S → NP VP; VP → VP PP | V NP | eats; PP → P NP; NP → Det N | she; V → eats; P → with; N → fish | fork; Det → a';
const ANBN = 'S → A B | A C; C → S B; A → a; B → b';

/** Throws unless every rule is A → B C or A → a (Chomsky normal form). */
export function checkCnf(g: Grammar): void {
  const bad = g.prods.find(
    (p) =>
      !(
        (p.rhs.length === 1 && !isNt(g, p.rhs[0])) ||
        (p.rhs.length === 2 && p.rhs.every((x) => isNt(g, x)))
      ),
  );
  if (bad)
    throw new InputError(
      `CYK needs every rule in the form A → B C or A → a. "${prodText(bad)}" is not – rewrite it with helper rules.`,
    );
}

/** The CYK table: `cell[len - 1][i]` holds the non-terminals that produce tokens i … i + len − 1. */
export function cykTable(g: Grammar, words: readonly string[]): Set<string>[][] {
  const n = words.length;
  const cell = Array.from({ length: n }, () => Array.from({ length: n }, () => new Set<string>()));
  words.forEach((w, i) =>
    g.prods.forEach((p) => p.rhs.length === 1 && p.rhs[0] === w && cell[0][i].add(p.lhs)),
  );
  for (let len = 2; len <= n; len++)
    for (let i = 0; i + len <= n; i++)
      for (let k = 1; k < len; k++)
        for (const p of g.prods)
          if (
            p.rhs.length === 2 &&
            cell[k - 1][i].has(p.rhs[0]) &&
            cell[len - k - 1][i + k].has(p.rhs[1])
          )
            cell[len - 1][i].add(p.lhs);
  return cell;
}

export const CYK: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'cyk',
  legend: [
    { state: 'active', label: 'Cell being filled' },
    { state: 'compare', label: 'The two parts of the split' },
    { state: 'found', label: 'Start symbol: the sentence fits' },
    { state: 'muted', label: 'No such piece' },
  ],
  help: 'Rules separated by ";", each of the form A → B C or A → a (Chomsky normal form). Row 1 holds single words, row 2 pairs of words, and so on; the cell in the last row covers the whole sentence. At most 8 words.',
  fields: [
    { id: 'grammar', label: 'Grammar', kind: 'text', default: ENGLISH },
    { id: 'input', label: 'Sentence', kind: 'text', default: 'she eats a fish with a fork' },
  ],
  examples: [
    { label: 'Not a sentence', values: { input: 'she fish eats' } },
    { label: 'aⁿbⁿ', values: { grammar: ANBN, input: 'a a a b b b' } },
    { label: 'One b too many', values: { grammar: ANBN, input: 'a a b b b' } },
  ],
  code: () => [
    'for each word wᵢ: cell[1, i] ← every A with a rule A → wᵢ',
    'for length = 2 … n, for each start i:',
    '  for each split: a left part of length k and a right part of length − k',
    '    for each rule A → B C: B in the left cell and C in the right cell → add A',
    'the sentence fits if the start symbol is in the cell of the whole sentence',
  ],
  random: (rand) => ({
    input: ['she eats a fish', 'she eats a fish with a fork', 'a fork eats she', 'she eats'][
      Math.floor(rand() * 4)
    ],
  }),
  run: (v) => {
    const g = parseGrammar(v['grammar']);
    checkCnf(g);
    const words = sentenceTokens(g, v['input'], 8);
    if (!words.length) throw new InputError('Type a sentence first.');
    const n = words.length;
    const cell = Array.from({ length: n }, () =>
      Array.from({ length: n }, () => new Set<string>()),
    );
    let at: [number, number] | null = null;
    let parts: [number, number][] = [];
    let done = false;

    const mark = (r: number, c: number): VisualState | undefined => {
      if (c + r + 1 > n) return 'muted';
      if (at && at[0] === r && at[1] === c) return 'active';
      if (parts.some(([pr, pc]) => pr === r && pc === c)) return 'compare';
      if (done && r === n - 1 && c === 0 && cell[r][c].has(g.start)) return 'found';
      return undefined;
    };
    const t = new SceneTracer(() => ({
      chips: [{ label: 'words', value: n }],
      panels: [
        matrixPanel(
          'table (row = length of the piece, column = where it starts)',
          cell.map((row) => row.map((s) => [...s].join(','))),
          mark,
          { rows: words.map((_, i) => `${i + 1}`), cols: [...words], cellSize: 66 },
        ),
      ],
    }));
    const piece = (len: number, i: number) => `"${words.slice(i, i + len).join(' ')}"`;
    const vars = () => ({ length: at ? at[0] + 1 : 1, start: at?.[1] ?? 0 });

    t.snap(
      `Goal: decide whether "${words.join(' ')}" can be produced by the grammar – with dynamic programming. Every piece of the sentence gets the set of non-terminals that can produce it, from single words up to the whole sentence. A long piece is built from two shorter pieces that are already known.`,
      -1,
      vars(),
    );
    words.forEach((w, i) => {
      at = [0, i];
      g.prods.forEach((p) => p.rhs[0] === w && p.rhs.length === 1 && cell[0][i].add(p.lhs));
      const found = [...cell[0][i]];
      t.snap(
        found.length
          ? `"${w}": the rules ${found.map((a) => `${a} → ${w}`).join(', ')} give { ${found.join(', ')} }.`
          : `No rule produces "${w}" directly, so this cell stays empty.`,
        0,
        vars(),
      );
    });
    for (let len = 2; len <= n; len++)
      for (let i = 0; i + len <= n; i++) {
        at = [len - 1, i];
        const found: string[] = [];
        for (let k = 1; k < len; k++) {
          parts = [
            [k - 1, i],
            [len - k - 1, i + k],
          ];
          const left = cell[k - 1][i];
          const right = cell[len - k - 1][i + k];
          const add = g.prods.filter(
            (p) => p.rhs.length === 2 && left.has(p.rhs[0]) && right.has(p.rhs[1]),
          );
          add.forEach((p) => cell[len - 1][i].add(p.lhs));
          found.push(...add.map((p) => p.lhs));
          t.snap(
            add.length
              ? `${piece(len, i)} = ${piece(k, i)} + ${piece(len - k, i + k)}: ${add.map((p) => `${prodText(p)}`).join(', ')} fit, so add ${[...new Set(add.map((p) => p.lhs))].join(', ')}.`
              : `${piece(len, i)} = ${piece(k, i)} + ${piece(len - k, i + k)}: ${!left.size || !right.size ? 'one part produces nothing' : `no rule A → B C with B in { ${[...left].join(', ')} } and C in { ${[...right].join(', ')} }`}.`,
            add.length ? 3 : 2,
            vars(),
          );
        }
        parts = [];
      }
    at = null;
    parts = [];
    done = true;
    const ok = cell[n - 1][0].has(g.start);
    return t.finish(
      ok
        ? `The cell of the whole sentence contains the start symbol ${g.start}: the sentence fits the grammar. The table took O(n³ · rules) steps – here ${plural((n * (n * n - 1)) / 6, 'split')}.`
        : `The cell of the whole sentence ${cell[n - 1][0].size ? `holds { ${[...cell[n - 1][0]].join(', ')} } but` : 'is empty and'} not ${g.start}: the sentence does not fit the grammar.`,
      4,
      { fits: ok },
    );
  },
};
