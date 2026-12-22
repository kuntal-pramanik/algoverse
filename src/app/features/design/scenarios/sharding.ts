import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { BarsPanel, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Message, clusterPanel, inRow } from './cluster';

type Strategy = 'range' | 'hash';

/** Ids live in 0–99, so a range split is easy to follow. */
const ID_MAX = 99;

const CODE: Record<Strategy, readonly string[]> = {
  range: [
    'for each row: shard ← the range that contains its id',
    'count the rows on every shard (the load)',
    'query a..b: ask only the shards whose range overlaps a..b',
    'add a shard: split the busiest range at its middle row',
    'move the rows above the split to the new shard',
  ],
  hash: [
    'for each row: shard ← hash(id) mod N   (here hash(id) = id)',
    'count the rows on every shard (the load)',
    'query a..b: one id asks one shard, a range asks all N',
    'add a shard: N ← N + 1, work out hash(id) mod N again for every row',
    'move every row whose shard changed',
  ],
};

interface Shard {
  /** Shard number: S0, S1, … */
  readonly nr: number;
  /** Range strategy only: the ids it holds. */
  lo: number;
  hi: number;
}

/** Shard boundaries for `n` equal ranges over 0–99. */
const equalRanges = (n: number): Shard[] =>
  Array.from({ length: n }, (_, i) => ({
    nr: i,
    lo: Math.floor((100 * i) / n),
    hi: Math.floor((100 * (i + 1)) / n) - 1,
  }));

/** Rows that move when the busiest range shard is split at its middle row. */
export function rangeSplit(
  ids: readonly number[],
  shards: readonly Shard[],
): { readonly split: number; readonly at: number; readonly moved: number[] } {
  const owner = (id: number) => shards.findIndex((s) => id >= s.lo && id <= s.hi);
  let split = 0;
  const count = (i: number) => ids.filter((id) => owner(id) === i).length;
  shards.forEach((_, i) => {
    if (count(i) > count(split)) split = i;
  });
  const s = shards[split];
  const mine = ids.filter((id) => owner(id) === split).sort((a, b) => a - b);
  // the new shard starts at the middle row; with fewer than two rows the range is halved
  const middle =
    mine.length >= 2 ? mine[Math.floor(mine.length / 2)] : Math.ceil((s.lo + s.hi + 1) / 2);
  const at = Math.min(Math.max(middle, s.lo + 1), s.hi);
  return { split, at, moved: mine.filter((id) => id >= at) };
}

export const SHARDING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'sharding',
  legend: [
    { state: 'new', label: 'Row being placed / new shard' },
    { state: 'frontier', label: 'Shard the query asks' },
    { state: 'found', label: 'Row the query returns' },
    { state: 'swap', label: 'Hot shard / row that moves' },
    { state: 'muted', label: 'Shard the query skips' },
  ],
  fields: [
    {
      id: 'strategy',
      label: 'Split by',
      kind: 'choice',
      default: 'range',
      options: [
        { id: 'range', label: 'Range of ids' },
        { id: 'hash', label: 'Hash of the id' },
      ],
    },
    {
      id: 'keys',
      label: 'User ids (0–99)',
      kind: 'text',
      default: '4, 9, 15, 22, 31, 38, 47, 53, 64, 70, 82, 95',
    },
    { id: 'shards', label: 'Shards', kind: 'number', default: '4', min: 2, max: 5 },
    { id: 'query', label: 'Query ids (a-b or one id)', kind: 'text', default: '20-45' },
    {
      id: 'grow',
      label: 'Then',
      kind: 'choice',
      default: 'add',
      options: [
        { id: 'add', label: 'Add a shard' },
        { id: 'keep', label: 'Keep the shards' },
      ],
    },
  ],
  examples: [
    {
      label: 'Hot shard (new users)',
      values: {
        strategy: 'range',
        keys: '12, 40, 81, 83, 84, 86, 87, 88, 90, 91, 92, 94, 96, 97',
        query: '85-95',
      },
    },
    {
      label: 'Hash: a range asks every shard',
      values: { strategy: 'hash', keys: '3, 8, 12, 17, 21, 26, 30, 35, 44, 58, 63, 77' },
    },
  ],
  help: 'Each row is a user with an id from 0 to 99. A router in front of the shards decides where a row lives and which shards a query must ask.',
  code: (v) => CODE[strategy(v['strategy'])],
  random: (rand, v) => {
    const pool = Array.from({ length: 100 }, (_, i) => i);
    const skewed = rand() < 0.4;
    const ids = new Set<number>();
    const count = randomInt(rand, 8, 16);
    while (ids.size < count)
      ids.add(skewed && rand() < 0.7 ? randomInt(rand, 70, 99) : pool[randomInt(rand, 0, 99)]);
    const a = randomInt(rand, 0, 90);
    const b = Math.min(ID_MAX, a + randomInt(rand, 0, 30));
    return {
      ...v,
      keys: [...ids].join(', '),
      shards: String(randomInt(rand, 2, 5)),
      query: a === b ? String(a) : `${a}-${b}`,
    };
  },
  run: (v) => {
    const by = strategy(v['strategy']);
    const ids = parseInts(v['keys'], { what: 'user ids', maxCount: 20, lo: 0, hi: ID_MAX });
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twice !== undefined)
      throw new InputError(`User id ${twice} appears twice; every row needs its own id.`);
    const n0 = parseOneInt(v['shards'], 'the number of shards', 2, 5);
    const [qa, qb] = parseQuery(v['query']);
    const grow = v['grow'] !== 'keep';

    let shards: Shard[] = equalRanges(n0);
    let n = n0;
    /** Where each row is now (shard number), -1 = not placed yet. */
    const at = new Map<number, number>(ids.map((id) => [id, -1]));
    const shardOf = (id: number): number =>
      by === 'hash' ? id % n : (shards.find((s) => id >= s.lo && id <= s.hi)?.nr ?? 0);
    const rows = (nr: number) => ids.filter((id) => at.get(id) === nr).sort((a, b) => a - b);

    let current = -1;
    let target = -1;
    let hot = -1;
    let fresh = -1;
    let asked = new Set<number>();
    let matched = new Set<number>();
    let moving = new Set<number>();
    let flying: Message[] = [];
    const names = () => Array.from({ length: n }, (_, i) => i);
    const range = (nr: number) => {
      const s = shards.find((x) => x.nr === nr);
      return s ? `${s.lo}–${s.hi}` : '';
    };

    const t = new SceneTracer(() => {
      const list = names();
      const width = Math.max(1, ...list.map((nr) => rows(nr).length));
      const spots = inRow(list.length, 0, 150, list.length > 4 ? 104 : 124);
      return {
        chips: [
          { label: 'shards', value: n },
          { label: 'rows', value: [...at.values()].filter((s) => s >= 0).length },
          { label: 'split by', value: by === 'range' ? 'range' : `id mod ${n}` },
        ],
        panels: [
          clusterPanel(
            'router → shards',
            [
              { id: 'R', x: 0, y: 0, label: 'router', width: 76 },
              ...list.map((nr) => ({
                id: `S${nr}`,
                ...spots[nr],
                label: `S${nr}`,
                width: 88,
                sub: `${by === 'range' ? `ids ${range(nr)}` : `mod ${n} = ${nr}`} · ${rows(nr).length}`,
                state: shardState(nr),
              })),
            ],
            list.map((nr) => ({
              from: 'R',
              to: `S${nr}`,
              directed: true,
              dashed: asked.size > 0 && !asked.has(nr),
              state: (nr === target || asked.has(nr) ? 'active' : undefined) as
                VisualState | undefined,
            })),
            flying,
          ),
          matrixPanel(
            'rows on each shard (user ids)',
            list.map((nr) => {
              const r = rows(nr);
              return Array.from({ length: width }, (_, i) => (i < r.length ? r[i] : ''));
            }),
            (r, c) => {
              const id = rows(r)[c];
              if (id === undefined) return 'muted';
              if (id === current || r === fresh) return 'new';
              if (moving.has(id)) return 'swap';
              if (matched.has(id)) return 'found';
              return undefined;
            },
            { rows: list.map((nr) => `S${nr}`), cellSize: 38 },
          ),
          {
            kind: 'bars',
            label: 'load: rows per shard',
            height: 150,
            bars: list.map((nr) => ({
              id: nr,
              value: rows(nr).length,
              caption: `S${nr}`,
              state: nr === hot ? 'swap' : nr === fresh ? 'new' : nr === target ? 'new' : undefined,
            })),
          } satisfies BarsPanel,
        ],
      };
    });
    function shardState(nr: number): VisualState | undefined {
      if (nr === fresh || nr === target) return 'new';
      if (nr === hot) return 'swap';
      if (asked.size) return asked.has(nr) ? 'frontier' : 'muted';
      return undefined;
    }

    t.snap(
      `Goal: one table is too big for one machine, so its ${plural(ids.length, 'row')} are split over ${n} shards (machines). ${
        by === 'range'
          ? `By range: each shard holds a block of ids – ${shards.map((s) => `S${s.nr} ${s.lo}–${s.hi}`).join(', ')}. Neighbouring ids stay together, which makes range queries cheap.`
          : `By hash: shard = hash(id) mod ${n}. Rows are scattered evenly, whatever the ids look like, but neighbouring ids end up on different shards.`
      }`,
      -1,
      { shards: n, rows: ids.length },
    );

    // 1. place every row
    for (const id of ids) {
      const s = shardOf(id);
      current = id;
      target = s;
      at.set(id, s);
      flying = [
        { id: `row${id}`, from: 'R', to: `S${s}`, label: String(id), at: 0.6, state: 'new' },
      ];
      t.snap(
        by === 'range'
          ? `Row ${id}: ${id} lies in ${range(s)}, the range of S${s}, so the router stores it there. S${s} now holds ${plural(rows(s).length, 'row')}.`
          : `Row ${id}: ${id} mod ${n} = ${s}, so it goes to S${s}. S${s} now holds ${plural(rows(s).length, 'row')}.`,
        0,
        { id, rule: by === 'range' ? range(s) : `${id} mod ${n}`, shard: `S${s}` },
      );
    }
    current = -1;
    target = -1;
    flying = [];

    // 2. load per shard
    const loads = names().map((nr) => rows(nr).length);
    const avg = ids.length / n;
    hot = loads.indexOf(Math.max(...loads));
    const ratio = loads[hot] / avg;
    t.snap(
      `Load per shard: ${names()
        .map((nr) => `S${nr} ${loads[nr]}`)
        .join(', ')}. The average is ${ids.length} / ${n} = ${fmt(avg)}. ${
        ratio >= 1.5
          ? `S${hot} holds ${loads[hot]}, ${fmt(ratio)} × the average: a hot shard. It gets most of the reads and writes and fills up first, while the others sit idle.`
          : `The busiest shard, S${hot}, holds ${loads[hot]} (${fmt(ratio)} × the average): the load is fairly even.`
      }`,
      1,
      { average: fmt(avg), busiest: `S${hot}`, 'busiest / average': fmt(ratio) },
    );
    const hotRatio = ratio;
    hot = -1;

    // 3. a query
    const point = qa === qb;
    asked = new Set(
      by === 'range'
        ? shards.filter((s) => s.hi >= qa && s.lo <= qb).map((s) => s.nr)
        : point
          ? [qa % n]
          : names(),
    );
    const what = point ? `id = ${qa}` : `ids ${qa}–${qb}`;
    flying = [...asked].map((nr) => ({
      id: `q${nr}`,
      from: 'R',
      to: `S${nr}`,
      label: 'q',
      at: 0.5,
    }));
    t.snap(
      by === 'range'
        ? `Query: all users with ${what}. The router compares ${point ? qa : `${qa}–${qb}`} with the ranges and asks only ${[...asked].map((nr) => `S${nr}`).join(', ')} – ${plural(asked.size, 'shard')} of ${n}.`
        : point
          ? `Query: the user with ${what}. ${qa} mod ${n} = ${qa % n}, so the router asks only S${qa % n}.`
          : `Query: all users with ${what}. Hashing scatters neighbouring ids, so any shard may hold some: the router must ask all ${n} shards (scatter-gather) and merge the answers.`,
      2,
      { query: what, 'shards asked': asked.size, of: n },
    );
    matched = new Set(ids.filter((id) => id >= qa && id <= qb));
    flying = [...asked].map((nr) => ({
      id: `q${nr}`,
      from: 'R',
      to: `S${nr}`,
      label: String(rows(nr).filter((id) => matched.has(id)).length),
      at: 0.15,
      state: 'found',
    }));
    const useful = [...asked].filter((nr) => rows(nr).some((id) => matched.has(id))).length;
    t.snap(
      `The answers come back: ${[...asked]
        .map((nr) => `S${nr} ${rows(nr).filter((id) => matched.has(id)).length}`)
        .join(
          ', ',
        )}. ${plural(matched.size, 'row')} match (${[...matched].sort((a, b) => a - b).join(', ') || 'none'}); ${
        asked.size - useful
          ? `${plural(asked.size - useful, 'shard')} did work for nothing.`
          : 'every shard asked had something to return.'
      }`,
      2,
      { matched: matched.size, 'shards asked': asked.size, useful },
    );
    flying = [];
    const queryAsked = asked.size;
    asked = new Set();
    matched = new Set();

    // 4. add a shard
    let moved = 0;
    let other = 0;
    if (grow) {
      if (by === 'hash') {
        const before = new Map(at);
        other = rangeSplit(ids, shards).moved.length;
        n += 1;
        fresh = n - 1;
        moving = new Set(ids.filter((id) => id % n !== before.get(id)));
        moved = moving.size;
        t.snap(
          `A new shard S${n - 1} joins, so N becomes ${n}. Every row's shard is worked out again with mod ${n}: ${
            moved
              ? `${plural(moved, 'row')} of ${ids.length} now belong somewhere else (${[...moving].map((id) => `${id}: S${before.get(id)} → S${id % n}`).join(', ')}).`
              : 'by luck no row changes its shard.'
          }`,
          3,
          { 'old N': n - 1, 'new N': n, moving: moved },
        );
        for (const id of ids) at.set(id, id % n);
        t.snap(
          `The ${plural(moved, 'row')} are copied over the network to their new shards. With hash mod N, changing N moves most rows – about N / (N + 1) of them. Splitting a range would have moved only ${other}.`,
          4,
          { moved, 'with a range split': other },
        );
      } else {
        const split = rangeSplit(ids, shards);
        const old = shards[split.split];
        const hi = old.hi;
        moving = new Set(split.moved);
        moved = split.moved.length;
        other = ids.filter((id) => id % n !== id % (n + 1)).length;
        hot = old.nr;
        t.snap(
          `A new shard joins. S${old.nr} (ids ${old.lo}–${hi}) is the busiest with ${plural(rows(old.nr).length, 'row')}, so its range is split at ${split.at}: S${old.nr} keeps ${old.lo}–${split.at - 1} and the new S${n} takes ${split.at}–${hi}.`,
          3,
          { split: `S${old.nr}`, at: split.at, moving: moved },
        );
        old.hi = split.at - 1;
        shards = [...shards, { nr: n, lo: split.at, hi }].sort((a, b) => a.lo - b.lo);
        n += 1;
        hot = -1;
        fresh = n - 1;
        for (const id of split.moved) at.set(id, n - 1);
        t.snap(
          `Only the ${plural(moved, 'row')} at or above ${split.at} (${split.moved.join(', ') || 'none'}) move to S${n - 1}; every other shard is untouched. With hash mod ${n - 1} → mod ${n}, ${plural(other, 'row')} would have moved.`,
          4,
          { moved, 'with hash mod N': other },
        );
      }
      moving = new Set();
      fresh = -1;
    }

    const end = names().map((nr) => rows(nr).length);
    return t.finish(
      `${plural(ids.length, 'row')} on ${n} shards: ${names()
        .map((nr) => `S${nr} ${end[nr]}`)
        .join(
          ', ',
        )}. After placing, the busiest shard held ${fmt(hotRatio)} × the average. The query asked ${plural(queryAsked, 'shard')}${
        grow ? `, and adding a shard moved ${plural(moved, 'row')} (the other way: ${other}).` : '.'
      } ${by === 'range' ? 'Ranges keep range queries cheap but can make hot shards.' : 'Hashing spreads the load but sends range queries everywhere.'}`,
      1,
      {
        shards: n,
        'busiest / average': fmt(hotRatio),
        'query asked': queryAsked,
        moved,
        placement: ids.map((id) => `${id}:S${at.get(id)}`).join(' '),
      },
    );
  },
};

function strategy(text: string | undefined): Strategy {
  return text === 'hash' ? 'hash' : 'range';
}

/** "20-45" or "37" → [a, b]. */
function parseQuery(text: string | undefined): [number, number] {
  const t = (text ?? '').trim();
  if (!t) throw new InputError('Type the ids to look for, e.g. 20-45 or 37.');
  const m = /^(\d{1,2})\s*(?:-|–|\.\.)\s*(\d{1,2})$/.exec(t);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > b)
      throw new InputError(`The range ${a}-${b} is backwards; write the smaller id first.`);
    return [a, b];
  }
  if (/^\d{1,2}$/.test(t)) return [Number(t), Number(t)];
  throw new InputError('Write the query as two ids with a dash, e.g. 20-45, or as one id (0–99).');
}

const fmt = (x: number): string => String(Math.round(x * 100) / 100);
