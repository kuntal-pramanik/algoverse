import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel } from '../../../ui/scene-view/scene';

const BASE = 31;
const MOD = 9973;
const code = (c: string) => c.charCodeAt(0) - 96;

const parseRange = (text: string | undefined, n: number): [number, number] => {
  const m = /^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$/.exec(text ?? '');
  if (!m) throw new InputError('Write each range as l-r, e.g. 0-3.');
  const [l, r] = [Number(m[1]), Number(m[2])];
  if (l > r || r >= n) throw new InputError(`Use ranges inside 0-${n - 1}.`);
  return [l, r];
};

export const STRING_HASHING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'string-hashing',
  legend: [
    { state: 'new', label: 'Computed now' },
    { state: 'active', label: 'First substring' },
    { state: 'frontier', label: 'Second substring' },
    { state: 'pivot', label: 'Prefix hashes used' },
  ],
  fields: [
    { id: 'text', label: 'Text (a–z)', kind: 'text', default: 'abcabxabcd' },
    { id: 'first', label: 'First range', kind: 'text', default: '0-2' },
    { id: 'second', label: 'Second range', kind: 'text', default: '6-8' },
  ],
  examples: [{ label: 'Different substrings', values: { first: '0-3', second: '6-9' } }],
  code: () => [
    'H[0] ← 0; P[0] ← 1',
    'for i ← 0 to n − 1',
    `  H[i + 1] ← (H[i] · ${BASE} + code(s[i])) mod ${MOD}`,
    `  P[i + 1] ← P[i] · ${BASE} mod ${MOD}`,
    `hash(l, r) ← (H[r + 1] − H[l] · P[r − l + 1]) mod ${MOD}`,
    'different hashes → surely different strings',
    'equal hashes → equal strings, almost certainly',
  ],
  random: (rand) => {
    const n = randomInt(rand, 8, 12);
    const len = randomInt(rand, 2, 3);
    const a = randomInt(rand, 0, 2);
    const b = randomInt(rand, a + len, n - len);
    const text = Array.from({ length: n }, () => 'ab'[randomInt(rand, 0, 1)]).join('');
    return { text, first: `${a}-${a + len - 1}`, second: `${b}-${b + len - 1}` };
  },
  run: (v) => {
    const s = parseText((v['text'] ?? '').toLowerCase(), 'text', 16, /[a-z]/);
    const n = s.length;
    const one = parseRange(v['first'], n);
    const two = parseRange(v['second'], n);
    const H: number[] = [0];
    const P: number[] = [1];
    let textMarks: Record<number, VisualState> = {};
    let hMarks: Record<number, VisualState> = {};
    const t = new SceneTracer(() => {
      const blank = (a: number[]) => Array.from({ length: n + 1 }, (_, i) => a[i] ?? '');
      return {
        panels: [
          cellsPanel('text', [...s], textMarks),
          { ...cellsPanel('H – hash of the first i characters', blank(H), hMarks), size: 48 },
          { ...cellsPanel(`P – powers of ${BASE}`, blank(P)), size: 48 },
        ],
      };
    });
    t.snap(
      `Goal: compare substrings without comparing letters. Read a string as a number in base ${BASE} (a = 1 … z = 26), keep only the remainder modulo ${MOD}, and any substring's hash comes from two prefix hashes.`,
      0,
      { base: BASE, mod: MOD },
    );
    for (let i = 0; i < n; i++) {
      const h = (H[i] * BASE + code(s[i])) % MOD;
      H.push(h);
      P.push((P[i] * BASE) % MOD);
      textMarks = { [i]: 'new' };
      hMarks = { [i]: 'pivot', [i + 1]: 'new' };
      t.snap(
        `"${s[i]}" has code ${code(s[i])}: H[${i + 1}] = (${H[i]} · ${BASE} + ${code(s[i])}) mod ${MOD} = ${h}.`,
        2,
        { i, 'H[i+1]': h, 'P[i+1]': P[i + 1] },
      );
    }
    const paint = ([l, r]: [number, number], tone: VisualState) => {
      for (let i = l; i <= r; i++) textMarks[i] = tone;
    };
    const hash = ([l, r]: [number, number]): number =>
      (((H[r + 1] - H[l] * P[r - l + 1]) % MOD) + MOD) % MOD;
    textMarks = {};
    const show = (q: [number, number], tone: VisualState, label: string) => {
      const [l, r] = q;
      paint(q, tone);
      hMarks = { [l]: 'pivot', [r + 1]: 'pivot' };
      t.snap(
        `${label} substring "${s.slice(l, r + 1)}": take H[${r + 1}] and cut off the first ${l} characters: (${H[r + 1]} − ${H[l]} · ${P[r - l + 1]}) mod ${MOD} = ${hash(q)}.`,
        4,
        { l, r, hash: hash(q) },
      );
    };
    show(one, 'active', 'First');
    show(two, 'frontier', 'Second');
    const [h1, h2] = [hash(one), hash(two)];
    const sameLen = one[1] - one[0] === two[1] - two[0];
    const equal = sameLen && h1 === h2;
    const really = s.slice(one[0], one[1] + 1) === s.slice(two[0], two[1] + 1);
    hMarks = {};
    return t.finish(
      !sameLen
        ? 'The substrings have different lengths, so they cannot be equal.'
        : !equal
          ? `${h1} ≠ ${h2}: the substrings are certainly different – decided in O(1).`
          : really
            ? `${h1} = ${h2}: equal hashes, and the substrings are indeed equal. A large modulus (or two of them) makes accidental matches extremely rare.`
            : `${h1} = ${h2}, yet the substrings differ: a collision! That is why real code uses a much larger modulus or checks the letters as well.`,
      equal ? 6 : 5,
      { first: h1, second: h2, equal },
    );
  },
};
