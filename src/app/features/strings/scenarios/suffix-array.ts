import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

export const SUFFIX_ARRAY: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'suffix-array',
  legend: [
    { state: 'active', label: 'Placed now' },
    { state: 'swap', label: 'Same key as the one above' },
    { state: 'compare', label: 'Middle of the search' },
    { state: 'found', label: 'Match' },
    { state: 'muted', label: 'Ruled out' },
  ],
  fields: [
    { id: 'text', label: 'Text', kind: 'text', default: 'banana' },
    { id: 'find', label: 'Pattern to look up', kind: 'text', default: 'ana' },
  ],
  examples: [{ label: 'mississippi', values: { text: 'mississippi', find: 'ssi' } }],
  code: () => [
    'rank[i] ← text[i]; k ← 1',
    'while ranks are not all different',
    '  sort suffixes by (rank[i], rank[i + k])',
    '  equal pairs get equal new ranks',
    '  k ← 2k                  ▸ now 2k characters are sorted',
    'SA ← suffix starts in sorted order',
    'find p: binary search the first suffix ≥ p',
    'all matches sit next to each other',
  ],
  random: (rand) => {
    const text = Array.from(
      { length: randomInt(rand, 7, 11) },
      () => 'abn'[randomInt(rand, 0, 2)],
    ).join('');
    const i = randomInt(rand, 0, text.length - 2);
    return { text, find: text.slice(i, i + 2) };
  },
  run: (v) => {
    const s = parseText(v['text'], 'text', 14).toLowerCase();
    const p = parseText(v['find'], 'pattern', 14).toLowerCase();
    const n = s.length;
    const letters = [...new Set(s)].sort();
    let rank = [...s].map((c) => letters.indexOf(c));
    let sa = Array.from({ length: n }, (_, i) => i);
    let keys: string[] = rank.map(String);
    let rowMark: (row: number) => VisualState | undefined = () => undefined;
    let k = 0;
    const t = new SceneTracer(() => ({
      chips: [{ label: 'characters sorted', value: Math.max(1, k) }],
      panels: [
        cellsPanel('text', [...s]),
        matrixPanel(
          'suffixes',
          sa.map((i) => [i, keys[i], rank[i], s.slice(i)]),
          (r) => rowMark(r),
          { cols: ['start', 'key', 'rank', 'suffix'], cellSize: Math.max(62, n * 8 + 14) },
        ),
      ],
    }));
    t.snap(
      `Goal: list all ${n} suffixes of "${s}" in alphabetical order. Comparing them letter by letter is slow, so sort by the first 1, 2, 4, 8 … letters and reuse the ranks of the round before.`,
      -1,
      { n },
    );
    sa.sort((a, b) => rank[a] - rank[b] || a - b);
    k = 1;
    t.snap('Round 0: sort by the first letter only. Equal letters share a rank.', 0, { k });
    for (; new Set(rank).size < n; k *= 2) {
      const second = (i: number) => (i + k < n ? rank[i + k] : -1);
      const old = rank;
      keys = old.map((r, i) => `${r},${second(i) < 0 ? '–' : second(i)}`);
      sa = [...sa].sort((a, b) => old[a] - old[b] || second(a) - second(b) || a - b);
      rowMark = () => undefined;
      t.snap(
        `Give every suffix the pair (own rank, rank of the suffix ${k} further right) and sort by it. The second half is already ranked, so ${2 * k} letters are compared at once.`,
        2,
        { k },
      );
      const fresh = new Array<number>(n).fill(0);
      for (let r = 1; r < n; r++) {
        const same = keys[sa[r]] === keys[sa[r - 1]];
        fresh[sa[r]] = fresh[sa[r - 1]] + (same ? 0 : 1);
      }
      rank = fresh;
      const ties = sa.filter((i, r) => r > 0 && rank[i] === rank[sa[r - 1]]).length;
      rowMark = (r) => (r > 0 && rank[sa[r]] === rank[sa[r - 1]] ? 'swap' : undefined);
      t.snap(
        ties
          ? `New ranks: equal pairs stay tied. ${plural(ties, 'tie')} left, so double the length and go on.`
          : 'New ranks: all pairs differ, so the order is final.',
        3,
        { ties, k: 2 * k },
      );
    }
    rowMark = () => 'active';
    t.snap(`The suffix array is [${sa.join(', ')}].`, 5, { SA: sa.join(' ') });
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const suffix = s.slice(sa[mid]);
      const less = suffix < p;
      rowMark = (r) => (r === mid ? 'compare' : r < lo || r >= hi ? 'muted' : undefined);
      t.snap(
        `Look up "${p}": the middle suffix "${suffix}" is ${less ? 'smaller, so continue below it' : 'not smaller, so continue above it'}.`,
        6,
        { lo, mid, hi },
      );
      if (less) lo = mid + 1;
      else hi = mid;
    }
    const hits: number[] = [];
    for (let r = lo; r < n && s.startsWith(p, sa[r]); r++) hits.push(sa[r]);
    rowMark = (r) => (r >= lo && r < lo + hits.length ? 'found' : 'muted');
    return t.finish(
      hits.length
        ? `"${p}" starts at ${[...hits].sort((a, b) => a - b).join(', ')}. All matches are neighbours in the suffix array, found with a binary search.`
        : `No suffix starts with "${p}", so it does not occur in the text.`,
      7,
      { SA: sa.join(' '), matches: [...hits].sort((a, b) => a - b).join(' ') },
    );
  },
};
