import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { sketchHash } from './sketch-hash';

const MAX_TOKENS = 30;
const MAX_TOTAL = 999;
const MAX_DISTINCT = 12;

const CODE = [
  'd rows × w columns of counters, all 0; one hash function per row',
  'add(x, c): for every row r: C[r][h_r(x)] += c',
  'estimate(x) = min over the rows of C[r][h_r(x)]',
  '  every cell of x also counts x, so the estimate is never too low',
  '  other items in the same cells (collisions) can make it too high',
  'heavy hitters: keep the k items with the largest estimates',
];

export interface CmsResult {
  readonly table: readonly (readonly number[])[];
  readonly estimate: ReadonlyMap<string, number>;
  readonly exact: ReadonlyMap<string, number>;
}

/** Column of `x` in row `r`. */
export const cmsColumn = (x: string, r: number, width: number, seed: number): number =>
  sketchHash(x, seed * 31 + r) % width;

/** Reads "cat dog*3 cat" as [item, count] pairs. */
export function parseStream(text: string | undefined): [string, number][] {
  const t = parseText(text, 'stream', 400);
  const tokens = t.split(/[\s,;]+/).filter(Boolean);
  if (tokens.length > MAX_TOKENS)
    throw new InputError(`Please use at most ${MAX_TOKENS} entries; write dog*5 for repeats.`);
  const out = tokens.map((tok): [string, number] => {
    const m = /^([a-z0-9_-]{1,10})(?:[*x×](\d{1,2}))?$/i.exec(tok);
    if (!m)
      throw new InputError(
        `"${tok}" is not an item: use a short word, optionally with *count, e.g. dog*5.`,
      );
    const c = m[2] ? Number(m[2]) : 1;
    if (c < 1) throw new InputError(`"${tok}": the count must be at least 1.`);
    return [m[1].toLowerCase(), c];
  });
  if (out.reduce((s, [, c]) => s + c, 0) > MAX_TOTAL)
    throw new InputError(`Please keep the stream to at most ${MAX_TOTAL} items in total.`);
  if (new Set(out.map(([x]) => x)).size > MAX_DISTINCT)
    throw new InputError(`Please use at most ${MAX_DISTINCT} different items.`);
  return out;
}

/** The sketch after the whole stream (used by the run and its spec). */
export function countMin(
  stream: readonly [string, number][],
  width: number,
  depth: number,
  seed: number,
): CmsResult {
  const table = Array.from({ length: depth }, () => new Array<number>(width).fill(0));
  const exact = new Map<string, number>();
  for (const [x, c] of stream) {
    exact.set(x, (exact.get(x) ?? 0) + c);
    for (let r = 0; r < depth; r++) table[r][cmsColumn(x, r, width, seed)] += c;
  }
  const estimate = new Map(
    [...exact.keys()].map((x) => [
      x,
      Math.min(...table.map((row, r) => row[cmsColumn(x, r, width, seed)])),
    ]),
  );
  return { table, estimate, exact };
}

export const COUNT_MIN_SKETCH: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'count-min-sketch',
  legend: [
    { state: 'visited', label: 'Counter just increased' },
    { state: 'compare', label: 'Cells of the item asked about' },
    { state: 'found', label: 'Smallest of them = estimate' },
    { state: 'swap', label: 'Overestimated (collision)' },
    { state: 'sorted', label: 'Exact' },
  ],
  fields: [
    {
      id: 'stream',
      label: 'Stream (dog*3 = dog three times)',
      kind: 'text',
      default: 'cat dog cat fox cat*3 dog emu owl dog*2 bee cat ant yak*2 cat',
    },
    { id: 'width', label: 'Width w (columns)', kind: 'number', default: '5', min: 2, max: 16 },
    {
      id: 'depth',
      label: 'Depth d (rows = hash functions)',
      kind: 'number',
      default: '3',
      min: 1,
      max: 5,
    },
    {
      id: 'seed',
      label: 'Seed for the hash functions',
      kind: 'number',
      default: '1',
      min: 1,
      max: 999,
    },
    { id: 'k', label: 'Top k heavy hitters', kind: 'number', default: '3', min: 1, max: 5 },
  ],
  examples: [
    { label: 'One row only: more collisions', values: { width: '4', depth: '1' } },
    { label: 'Wide table: exact counts', values: { width: '16', depth: '4', seed: '3' } },
  ],
  help: 'Every item of the stream adds 1 (or its count) to one cell per row. Asking for an item reads its cells and takes the smallest. The table never stores the items themselves.',
  code: () => CODE,
  random: (rand, v) => {
    const words = ['cat', 'dog', 'fox', 'emu', 'owl', 'bee', 'ant', 'yak'];
    return {
      ...v,
      stream: Array.from({ length: randomInt(rand, 5, 16) }, () => {
        const w = words[randomInt(rand, 0, randomInt(rand, 2, 7))];
        return rand() < 0.2 ? `${w}*${randomInt(rand, 2, 9)}` : w;
      }).join(' '),
      width: String(randomInt(rand, 2, 12)),
      depth: String(randomInt(rand, 1, 4)),
      seed: String(randomInt(rand, 1, 999)),
      k: String(randomInt(rand, 1, 4)),
    };
  },
  run: (v) => {
    const stream = parseStream(v['stream']);
    const w = parseOneInt(v['width'], 'the width', 2, 16);
    const d = parseOneInt(v['depth'], 'the depth', 1, 5);
    const seed = parseOneInt(v['seed'], 'the seed', 1, 999);
    const k = parseOneInt(v['k'], 'k', 1, 5);
    const table = Array.from({ length: d }, () => new Array<number>(w).fill(0));
    const exact = new Map<string, number>();
    const col = (x: string, r: number) => cmsColumn(x, r, w, seed);
    let marks = new Map<string, VisualState>();
    let total = 0;
    let rank: { x: string; est: number; ex: number }[] = [];

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'items added', value: total },
        { label: 'different items', value: exact.size },
        { label: 'counters', value: `${d} × ${w} = ${d * w}` },
      ],
      panels: [
        matrixPanel(
          'counters C[row][column]',
          table.map((row) => [...row]),
          (r, c) => marks.get(`${r}:${c}`),
          {
            rows: table.map((_, r) => `h${r + 1}`),
            cols: Array.from({ length: w }, (_, c) => String(c)),
          },
        ),
        rank.length
          ? cellsPanel(
              'estimate (exact below)',
              rank.map((e) => `${e.x} ${e.est}`),
              Object.fromEntries(rank.map((e, i) => [i, e.est > e.ex ? 'swap' : 'sorted'])),
              [],
              rank.map((e) => String(e.ex)),
            )
          : cellsPanel(
              'exact counts so far (kept here only to check the sketch)',
              exact.size ? [...exact.keys()] : ['–'],
              {},
              [],
              exact.size ? [...exact.values()].map(String) : [''],
            ),
      ],
    }));

    const N = stream.reduce((s, [, c]) => s + c, 0);
    t.snap(
      `Goal: count how often each item appears in a stream of ${N} items using only ${d} × ${w} = ${d * w} counters – far fewer than one per possible item. Each item adds to one counter per row (picked by that row's hash function). Many items share counters, so a count can only come out too high, never too low; ${d === 1 ? 'with a single row, every collision shows up in the answer' : `taking the smallest of the ${d} counters keeps the error small`}.`,
      0,
      { N, w, d },
    );
    for (const [x, c] of stream) {
      total += c;
      exact.set(x, (exact.get(x) ?? 0) + c);
      marks = new Map();
      const cols = table.map((_, r) => col(x, r));
      cols.forEach((cc, r) => {
        table[r][cc] += c;
        marks.set(`${r}:${cc}`, 'visited');
      });
      t.snap(
        `Add ${c === 1 ? `"${x}"` : `"${x}" × ${c}`}: ${cols.map((cc, r) => `h${r + 1}(${x}) = ${cc}`).join(', ')}. ${d === 1 ? 'This counter goes' : `Each of these ${d} counters goes`} up by ${c}: ${cols.map((cc, r) => `C[${r + 1}][${cc}] = ${table[r][cc]}`).join(', ')}.`,
        1,
        Object.fromEntries(cols.map((cc, r) => [`h${r + 1}(${x})`, cc])),
      );
    }
    const items = [...exact.keys()];
    const est = new Map<string, number>();
    for (const x of items) {
      const cols = table.map((_, r) => col(x, r));
      const vals = cols.map((cc, r) => table[r][cc]);
      const e = Math.min(...vals);
      est.set(x, e);
      const best = vals.indexOf(e);
      marks = new Map(
        cols.map((cc, r) => [`${r}:${cc}`, r === best ? 'found' : 'compare'] as const),
      );
      const ex = exact.get(x) ?? 0;
      const sharers = items.filter((y) => y !== x && col(y, best) === cols[best]);
      t.snap(
        `How often did "${x}" appear? Its counters hold ${vals.join(', ')}; the smallest is ${e}. Exact: ${ex}. ${e === ex ? 'Spot on: in at least one row nobody else shares its counter.' : `Too high by ${e - ex}: even its best counter, C[${best + 1}][${cols[best]}], is shared with ${sharers.join(', ')}.`}`,
        e === ex ? 2 : 4,
        { item: x, counters: vals.join(', '), estimate: e, exact: ex },
      );
    }
    marks = new Map();
    rank = items
      .map((x) => ({ x, est: est.get(x) ?? 0, ex: exact.get(x) ?? 0 }))
      .sort((a, b) => b.est - a.est || a.x.localeCompare(b.x))
      .slice(0, k);
    const trueTop = [...items]
      .sort((a, b) => (exact.get(b) ?? 0) - (exact.get(a) ?? 0) || a.localeCompare(b))
      .slice(0, k);
    // ties at the k-th exact count: any of the tied items is a correct answer
    const bar = exact.get(trueTop[trueTop.length - 1]) ?? 0;
    const same = rank.every((e) => e.ex >= bar);
    t.snap(
      `Heavy hitters: the top ${k} by estimate are ${rank.map((e) => `${e.x} (${e.est})`).join(', ')}. By exact count they are ${trueTop.map((x) => `${x} (${exact.get(x)})`).join(', ')} – ${same ? 'the same items' : 'not the same: a collision pushed a small item up'}. Real systems keep such a small top-k list while the stream passes, because the sketch itself does not remember item names.`,
      5,
      { k, match: same ? 'yes' : 'no' },
    );
    const over = items.filter((x) => (est.get(x) ?? 0) > (exact.get(x) ?? 0));
    const worst = Math.max(0, ...items.map((x) => (est.get(x) ?? 0) - (exact.get(x) ?? 0)));
    const eps = Math.E / w;
    return t.finish(
      `${items.length} different items, ${N} in total, in ${d * w} counters. ${over.length ? `${plural(over.length, 'estimate')} came out too high (worst by ${worst})` : 'Every estimate was exact'}, and none too low. The theory: with ε = e / w = ${eps.toFixed(2)}, an estimate exceeds the truth by more than ε·N = ${(eps * N).toFixed(1)} with chance at most e^(−d) = ${Math.exp(-d).toFixed(3)}. Wider rows cut the error; more rows cut the chance of a bad surprise.`,
      3,
      { overestimated: over.length, worst, epsN: (eps * N).toFixed(1) },
    );
  },
};
