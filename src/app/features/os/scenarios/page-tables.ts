import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { ScenePanel, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';

const PAGES = 64;

/** A table on some level; `prefix` holds the indexes that lead to it. */
interface Table {
  readonly prefix: readonly number[];
  /** Tables of the last level hold frames, the others say whether a lower table exists. */
  readonly entries: (number | null)[];
}

export const PAGE_TABLES: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'page-tables',
  legend: [
    { state: 'visited', label: 'In use' },
    { state: 'new', label: 'New' },
    { state: 'active', label: 'Followed' },
    { state: 'found', label: 'Frame found' },
    { state: 'removed', label: 'Missing' },
    { state: 'muted', label: 'Unused entry' },
  ],
  help: `The program has room for ${PAGES} pages (0–${PAGES - 1}) but uses only some of them. Frames are given out in the order of the pages you type.`,
  fields: [
    {
      id: 'levels',
      label: 'Table',
      kind: 'choice',
      default: '2',
      options: [
        { id: '2', label: 'Two levels (8 · 8)' },
        { id: '3', label: 'Three levels (4 · 4 · 4)' },
      ],
    },
    { id: 'pages', label: 'Pages in use', kind: 'text', default: '0, 1, 2, 3, 61, 62, 63' },
    {
      id: 'find',
      label: 'Then look up page',
      kind: 'number',
      default: '62',
      min: 0,
      max: PAGES - 1,
    },
  ],
  examples: [
    {
      label: 'Spread out: the worst case',
      values: { pages: '0, 8, 16, 24, 32, 40, 48, 56', find: '40' },
    },
    { label: 'A page that does not exist', values: { find: '20' } },
  ],
  code: () => [
    'root ← empty table',
    'map(page, frame):',
    '  split page into one index per level',
    '  on each level: create the next table if it is missing',
    '  last table[last index] ← frame',
    'lookup(page): follow the indexes; a missing table means: not mapped',
    'memory ← tables that exist · entries per table',
  ],
  random: (rand) => {
    const start = randomInt(rand, 0, 50);
    const pages = new Set<number>(Array.from({ length: 4 }, (_, i) => start + i));
    while (pages.size < 7) pages.add(randomInt(rand, 0, PAGES - 1));
    const list = [...pages];
    return { pages: list.join(', '), find: String(list[randomInt(rand, 0, 6)]) };
  },
  run: (v) => {
    const levels = Number(v['levels']);
    const base = levels === 2 ? 8 : 4;
    const pages = parseInts(v['pages'], { what: 'pages', maxCount: 12, lo: 0, hi: PAGES - 1 });
    if (new Set(pages).size !== pages.length) throw new InputError('List every page only once.');
    const find = parseOneInt(v['find'], 'the page to look up', 0, PAGES - 1);

    const indexes = (page: number) =>
      Array.from({ length: levels }, (_, l) => Math.floor(page / base ** (levels - 1 - l)) % base);
    const empty = () => Array.from({ length: base }, () => null);
    const tables: Table[][] = Array.from({ length: levels }, () => []);
    tables[0].push({ prefix: [], entries: empty() });
    let marks: { level: number; key: string; index: number; state: VisualState }[] = [];
    const key = (p: readonly number[]) => p.join('.');
    const count = () => tables.flat().length;
    const size = () => count() * base;
    const ordered = (l: number) =>
      [...tables[l]].sort((a, b) => key(a.prefix).localeCompare(key(b.prefix)));

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'tables', value: count() },
        { label: 'entries', value: size() },
        { label: 'one flat table', value: PAGES },
      ],
      panels: tables.map((_, l): ScenePanel => {
        const list = ordered(l);
        if (!list.length) return { kind: 'cells', label: `level ${l + 1} tables`, cells: [] };
        const last = l === levels - 1;
        return matrixPanel(
          l === 0
            ? 'level 1 – the only table that must exist'
            : `level ${l + 1} tables${last ? ' – frame of each page' : ''}`,
          list.map((x) => x.entries.map((e) => (e === null ? '' : last ? e : '↓'))),
          (r, c) =>
            marks.find((m) => m.level === l && m.key === key(list[r].prefix) && m.index === c)
              ?.state ?? (list[r].entries[c] === null ? 'muted' : 'visited'),
          {
            rows: list.map((x) => (l ? `[${key(x.prefix)}]` : '[ ]')),
            cols: Array.from({ length: base }, (_, i) => `${i}`),
            cellSize: 36,
          },
        );
      }),
    }));
    t.snap(
      `Goal: store where each page is, but do not waste memory on pages that nobody uses. One flat table needs ${PAGES} entries for every program. With ${levels} levels only the parts that are needed exist.`,
      -1,
      { entries: size() },
    );
    pages.forEach((page, frame) => {
      marks = [];
      const idx = indexes(page);
      t.snap(
        `Page ${page} = ${idx.map((x, l) => (l === levels - 1 ? `${x}` : `${x} · ${base ** (levels - 1 - l)}`)).join(' + ')}, so the indexes are ${idx.join(', ')}.`,
        2,
        { page, indexes: idx.join(', ') },
      );
      for (let l = 0; l < levels - 1; l++) {
        const table = tables[l].find((x) => key(x.prefix) === key(idx.slice(0, l)))!;
        const missing = table.entries[idx[l]] === null;
        if (missing) {
          table.entries[idx[l]] = 1;
          tables[l + 1].push({ prefix: idx.slice(0, l + 1), entries: empty() });
        }
        marks.push({
          level: l,
          key: key(table.prefix),
          index: idx[l],
          state: missing ? 'new' : 'active',
        });
        t.snap(
          missing
            ? `Level ${l + 1}, entry ${idx[l]} is empty. Create a table of ${base} entries on level ${l + 2} and point to it.`
            : `Level ${l + 1}, entry ${idx[l]} already points to a table. Follow it, nothing new is needed.`,
          3,
          { page, tables: count(), entries: size() },
        );
      }
      const table = tables[levels - 1].find((x) => key(x.prefix) === key(idx.slice(0, -1)))!;
      table.entries[idx[levels - 1]] = frame;
      marks.push({
        level: levels - 1,
        key: key(table.prefix),
        index: idx[levels - 1],
        state: 'new',
      });
      t.snap(`Write frame ${frame} into entry ${idx[levels - 1]} of the last table.`, 4, {
        page,
        frame,
        entries: size(),
      });
    });
    marks = [];
    const idx = indexes(find);
    let result: number | null = null;
    for (let l = 0; l < levels; l++) {
      const prefix = idx.slice(0, l);
      const entry = tables[l].find((x) => key(x.prefix) === key(prefix))!.entries[idx[l]];
      const last = l === levels - 1;
      marks.push({
        level: l,
        key: key(prefix),
        index: idx[l],
        state: entry === null ? 'removed' : last ? 'found' : 'active',
      });
      t.snap(
        entry === null
          ? `Look up page ${find}: level ${l + 1}, entry ${idx[l]} is empty, so the page is not mapped. The program gets an error.`
          : last
            ? `Level ${l + 1}, entry ${idx[l]}: page ${find} is in frame ${entry}. That took ${levels} memory accesses instead of 1.`
            : `Look up page ${find}: level ${l + 1}, entry ${idx[l]} leads to the next table.`,
        5,
        { page: find, level: l + 1 },
      );
      if (entry === null) break;
      if (last) result = entry;
    }
    const entries = size();
    return t.finish(
      `${plural(pages.length, 'page')} in use need ${count()} tables with ${base} entries each = ${entries} entries. One flat table always has ${PAGES}. ${
        entries < PAGES
          ? `That saves ${PAGES - entries}. With real 64-bit addresses the difference is enormous.`
          : 'Here the levels do not pay off: the pages are spread over too many parts.'
      } The price is one memory access per level, which the TLB hides most of the time.`,
      6,
      { tables: count(), entries, frame: result ?? 'not mapped' },
    );
  },
};
