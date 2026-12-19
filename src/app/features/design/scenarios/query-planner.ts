import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { PlaneSegment } from '../../../ui/plane-view/plane-view';
import { BarsPanel, PlanePanel, SceneTracer } from '../../../ui/scene-view/scene';

/** The column holds whole numbers 1–1000, spread evenly. */
const VALUES = 1000;
/** Keys per index page: a B-tree level multiplies the reach by this. */
const FANOUT = 100;
/** Ranges tried in the sweep (number of matching values out of 1000). */
const SWEEP = [1, 2, 5, 10, 50, 200];

const CODE = [
  'selectivity ← matching values / all values (statistics: evenly spread)',
  'rows found k ← table rows × selectivity',
  'index plan: walk down the B-tree (h pages), then fetch k rows – one random read each',
  'full scan: read every page of the table in order – one sequential read each',
  'pick the plan with the lower estimated cost',
];

export interface Plan {
  readonly pages: number;
  readonly height: number;
  readonly k: number;
  readonly index: number;
  readonly scan: number;
  readonly pick: 'index' | 'scan';
  /** Largest number of rows for which the index is still cheaper (−1 = never). */
  readonly breakEven: number;
}

/** Height of a B-tree with `FANOUT` keys per page over `rows` rows. */
export function treeHeight(rows: number): number {
  let h = 1;
  for (let reach = FANOUT; reach < rows; reach *= FANOUT) h++;
  return h;
}

/** The planner's estimate for a query that matches `k` rows. */
export function plan(rows: number, perPage: number, ratio: number, k: number): Plan {
  const pages = Math.ceil(rows / perPage);
  const height = treeHeight(rows);
  const index = ratio * (height + k);
  const scan = pages;
  // ratio × (h + k) < pages  ⇔  k < pages / ratio − h
  const room = pages / ratio - height;
  const breakEven = room > 0 ? Math.ceil(room) - 1 : -1;
  return { pages, height, k, index, scan, pick: index < scan ? 'index' : 'scan', breakEven };
}

export const QUERY_PLANNER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'query-planner',
  legend: [
    { state: 'found', label: 'Chosen plan' },
    { state: 'compare', label: 'Index plan' },
    { state: 'frontier', label: 'Full scan' },
    { state: 'swap', label: 'Break-even point' },
    { state: 'muted', label: 'Plan not chosen' },
  ],
  fields: [
    {
      id: 'rows',
      label: 'Rows in the table',
      kind: 'number',
      default: '100000',
      min: 100,
      max: 10000000,
    },
    { id: 'perPage', label: 'Rows per page', kind: 'number', default: '100', min: 1, max: 1000 },
    {
      id: 'query',
      label: 'WHERE col BETWEEN (a-b, or one value)',
      kind: 'text',
      default: '500-501',
    },
    {
      id: 'ratio',
      label: 'Random read / sequential read cost',
      kind: 'number',
      default: '4',
      min: 1,
      max: 50,
    },
  ],
  examples: [
    { label: 'Wide range: full scan wins', values: { query: '100-400' } },
    { label: 'One value: the index wins', values: { query: '42' } },
    { label: 'Small table', values: { rows: '2000', query: '500-501' } },
  ],
  help: 'The column holds the numbers 1 to 1000, spread evenly over the rows; a B-tree index on it holds 100 keys per page. Costs are counted in page reads, a sequential read costing 1.',
  code: () => CODE,
  random: (rand, v) => {
    const a = randomInt(rand, 1, 1000);
    const b = Math.min(VALUES, a + [0, 1, 4, 20, 150, 500][randomInt(rand, 0, 5)]);
    return {
      ...v,
      rows: String([2000, 10000, 50000, 100000, 1000000][randomInt(rand, 0, 4)]),
      perPage: String([20, 50, 100, 200][randomInt(rand, 0, 3)]),
      query: a === b ? String(a) : `${a}-${b}`,
      ratio: String(randomInt(rand, 1, 8)),
    };
  },
  run: (v) => {
    const rows = parseOneInt(v['rows'], 'the number of rows', 100, 10_000_000);
    const perPage = parseOneInt(v['perPage'], 'the rows per page', 1, 1000);
    const ratio = parseOneInt(v['ratio'], 'the cost of a random read', 1, 50);
    const [a, b] = parseRange(v['query']);
    const matching = b - a + 1;
    const sel = matching / VALUES;
    const k = Math.round(rows * sel);
    const p = plan(rows, perPage, ratio, k);
    const crossSel = Math.max(0, p.breakEven) / rows;
    const xMax = Math.min(1, Math.max(crossSel * 2.5, sel * 1.4, 0.005));
    const yMax = p.scan * 2;
    const X = (s: number) => round((Math.min(s, xMax) / xMax) * 100);
    const Y = (c: number) => round((Math.min(c, yMax) / yMax) * 100);
    /** Selectivity at which the index cost reaches `cost`. */
    const indexSelAt = (cost: number) => Math.max(0, (cost / ratio - p.height) / rows);

    let probe: { s: number; label: string } | null = null;
    let shown: 'none' | 'index' | 'both' | 'pick' = 'none';
    let showCross = false;
    const t = new SceneTracer(() => {
      const indexEnd = Math.min(xMax, indexSelAt(yMax));
      const segments: PlaneSegment[] = [];
      if (shown !== 'none')
        segments.push({
          id: 'index',
          x1: 0,
          y1: Y(ratio * p.height),
          x2: X(indexEnd),
          y2: Y(ratio * (p.height + rows * indexEnd)),
          state: shown === 'pick' && p.pick !== 'index' ? 'muted' : 'compare',
        });
      if (shown === 'both' || shown === 'pick')
        segments.push({
          id: 'scan',
          x1: 0,
          y1: Y(p.scan),
          x2: 100,
          y2: Y(p.scan),
          state: shown === 'pick' && p.pick !== 'scan' ? 'muted' : 'frontier',
        });
      const at = probe ?? { s: sel, label: 'your query' };
      const atK = rows * at.s;
      const cheaper = ratio * (p.height + atK) < p.scan ? 'index' : 'scan';
      const points =
        shown === 'none'
          ? []
          : [
              {
                id: 'q-index',
                x: X(at.s),
                y: Y(ratio * (p.height + atK)),
                label: `${at.label}: index ${fmt(ratio * (p.height + atK))}`,
                state: (cheaper === 'index' ? 'found' : 'compare') as VisualState,
              },
              ...(shown === 'index'
                ? []
                : [
                    {
                      id: 'q-scan',
                      x: X(at.s),
                      y: Y(p.scan),
                      label: `scan ${fmt(p.scan)}`,
                      state: (cheaper === 'scan' ? 'found' : 'frontier') as VisualState,
                    },
                  ]),
              ...(showCross && p.breakEven >= 0
                ? [
                    {
                      id: 'cross',
                      x: X(crossSel),
                      y: Y(ratio * (p.height + p.breakEven)),
                      label: `break-even ≈ ${pct(crossSel)}`,
                      state: 'swap' as VisualState,
                    },
                  ]
                : []),
            ];
      const plane: PlanePanel = {
        kind: 'plane',
        label: `cost (up, to ${fmt(yMax)} page reads) against selectivity (right, to ${pct(xMax)})`,
        points,
        segments,
      };
      const bars: BarsPanel = {
        kind: 'bars',
        label: 'estimated cost of your query (page reads)',
        height: 140,
        bars: [
          {
            id: 0,
            value: shown === 'none' ? 0 : p.index,
            caption: 'index',
            state: shown === 'pick' ? (p.pick === 'index' ? 'found' : 'muted') : 'compare',
          },
          {
            id: 1,
            value: shown === 'none' || shown === 'index' ? 0 : p.scan,
            caption: 'full scan',
            state: shown === 'pick' ? (p.pick === 'scan' ? 'found' : 'muted') : 'frontier',
          },
        ],
      };
      return {
        chips: [
          { label: 'rows', value: fmt(rows) },
          { label: 'pages', value: fmt(p.pages) },
          { label: 'index height', value: p.height },
          { label: 'selectivity', value: pct(sel) },
        ],
        panels: [bars, plane],
      };
    });

    const where = a === b ? `col = ${a}` : `col BETWEEN ${a} AND ${b}`;
    t.snap(
      `Goal: answer SELECT * WHERE ${where} as cheaply as possible. The planner never runs both plans – it estimates the cost of each from statistics and runs the cheaper one. An index is not always faster: every row it finds costs a random disk read.`,
      -1,
      { rows: fmt(rows), 'rows per page': perPage, 'random / sequential': ratio },
    );
    t.snap(
      `The table: ${fmt(rows)} rows, ${perPage} per page, so ⌈${fmt(rows)} / ${perPage}⌉ = ${count(p.pages, 'page')}. The B-tree index holds ${FANOUT} keys per page; ${FANOUT}^${p.height} = ${fmt(FANOUT ** p.height)} ≥ ${fmt(rows)}, so it is ${p.height} ${p.height === 1 ? 'level' : 'levels'} deep.`,
      -1,
      { pages: fmt(p.pages), height: p.height },
    );
    t.snap(
      `Selectivity: the query matches ${matching} of the ${VALUES} possible values, ${matching} / ${VALUES} = ${pct(sel)}. With the values spread evenly the planner expects k = ${fmt(rows)} × ${pct(sel)} = ${count(k, 'row')}.`,
      1,
      { selectivity: pct(sel), k: fmt(k) },
    );
    shown = 'index';
    t.snap(
      `Index plan: ${count(p.height, 'page read')} to walk down the tree, then ${count(k, 'row fetch', 'row fetches')}. The matching rows are scattered over the table, so each fetch is a random read costing ${ratio}: ${ratio} × (${p.height} + ${fmt(k)}) = ${fmt(p.index)}. On the chart its cost grows with the selectivity.`,
      2,
      { 'index cost': fmt(p.index) },
    );
    shown = 'both';
    t.snap(
      `Full scan: read all ${count(p.pages, 'page')} one after another and test every row. Sequential reads cost 1 each, so ${fmt(p.scan)} – the same whatever the query asks for (the flat line).`,
      3,
      { 'index cost': fmt(p.index), 'scan cost': fmt(p.scan) },
    );
    shown = 'pick';
    t.snap(
      p.pick === 'index'
        ? `${fmt(p.index)} < ${fmt(p.scan)}: the planner uses the index. Only ${count(k, 'row is', 'rows are')} needed, so jumping straight to them beats reading the whole table.`
        : `${fmt(p.index)} ≥ ${fmt(p.scan)}: the planner does a full scan. Walking the index and fetching ${count(k, 'row')} with random reads would cost more than simply reading all ${count(p.pages, 'page')} in order.`,
      4,
      {
        'index cost': fmt(p.index),
        'scan cost': fmt(p.scan),
        plan: p.pick === 'index' ? 'index' : 'full scan',
      },
    );

    // how the choice changes with the selectivity
    for (const m of SWEEP) {
      const s = m / VALUES;
      const kk = Math.round(rows * s);
      const q = plan(rows, perPage, ratio, kk);
      probe = { s, label: `${m} ${m === 1 ? 'value' : 'values'}` };
      t.snap(
        `What if the query matched ${m} ${m === 1 ? 'value' : 'values'} (${pct(s)}, k = ${count(kk, 'row')})? Index ${ratio} × (${p.height} + ${fmt(kk)}) = ${fmt(q.index)}, full scan ${fmt(q.scan)} → ${q.pick === 'index' ? 'index' : 'full scan'}.`,
        4,
        { selectivity: pct(s), k: fmt(kk), 'index cost': fmt(q.index), 'scan cost': fmt(q.scan) },
      );
    }
    probe = null;
    showCross = true;
    t.snap(
      p.breakEven >= 0
        ? `Break-even: the index wins while ${ratio} × (${p.height} + k) < ${fmt(p.scan)}, that is k < ${fmt(p.scan)} / ${ratio} − ${p.height} = ${fmt(p.scan / ratio - p.height)}. So at most ${count(p.breakEven, 'row')} – a selectivity of about ${pct(crossSel)}. Beyond that a full scan is cheaper.`
        : `Break-even: even k = 0 costs ${ratio} × ${p.height} = ${fmt(ratio * p.height)} ≥ ${fmt(p.scan)} for the index, so on a table this small a full scan always wins.`,
      4,
      {
        'break-even rows': p.breakEven >= 0 ? fmt(p.breakEven) : 'never',
        'break-even selectivity': pct(crossSel),
      },
    );

    return t.finish(
      `Plan for ${where}: ${p.pick === 'index' ? 'index scan' : 'full table scan'} (estimated ${fmt(Math.min(p.index, p.scan))} against ${fmt(Math.max(p.index, p.scan))}). ${p.breakEven >= 0 ? `The index pays off only while the query is selective enough – here up to ${count(p.breakEven, 'row')} (${pct(crossSel)} of the table).` : 'On a table this small the index never pays off.'} Cheaper random reads (an SSD, a smaller ratio) or a clustered index move the break-even point to the right.`,
      4,
      {
        plan: p.pick === 'index' ? 'index' : 'full scan',
        'index cost': fmt(p.index),
        'scan cost': fmt(p.scan),
        'break-even rows': p.breakEven >= 0 ? fmt(p.breakEven) : 'never',
      },
    );
  },
};

/** "200-260" or "250" → [a, b] within 1–1000. */
function parseRange(text: string | undefined): [number, number] {
  const t = (text ?? '').trim();
  if (!t) throw new InputError('Type the values to look for, e.g. 200-260 or 250.');
  const m = /^(\d{1,4})\s*(?:-|–|\.\.)\s*(\d{1,4})$/.exec(t) ?? /^(\d{1,4})()$/.exec(t);
  if (!m)
    throw new InputError(
      'Write the query as two values with a dash, e.g. 200-260, or as one value.',
    );
  const a = Number(m[1]);
  const b = m[2] === '' ? a : Number(m[2]);
  if (a < 1 || b > VALUES || a > VALUES || b < 1)
    throw new InputError(`The column holds the values 1 to ${VALUES}; keep the query inside that.`);
  if (a > b)
    throw new InputError(`The range ${a}-${b} is backwards; write the smaller value first.`);
  return [a, b];
}

const round = (x: number): number => Math.round(x * 10) / 10;

/** 100000 → "100,000"; fractions keep one decimal. */
function fmt(x: number): string {
  const r = Math.round(x * 10) / 10;
  const [whole, frac] = String(Math.abs(r)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${r < 0 ? '−' : ''}${grouped}${frac ? `.${frac}` : ''}`;
}

/** 0.00247 → "0.247%". */
function pct(x: number): string {
  const v = x * 100;
  const digits = v >= 10 ? 1 : v >= 1 ? 2 : 3;
  return `${Number(v.toFixed(digits))}%`;
}

const count = (n: number, one: string, many = `${one}s`): string =>
  `${fmt(n)} ${n === 1 ? one : many}`;
