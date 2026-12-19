import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  ScenePanel,
  SceneTracer,
  cellsPanel,
  matrixPanel,
  plural,
} from '../../../ui/scene-view/scene';
import { Box, Link, Message, clusterPanel, inColumn } from './cluster';

type Stage = 'one' | 'cache' | 'many';

export const BASE62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const RANGE = 1000;
const SERVERS = 3;
const PAGES = [
  'example.com/recipes/lemon-cake',
  'example.com/blog/2026/12/how-caches-work',
  'example.com/shop/item/48213?colour=blue',
  'example.com/docs/getting-started',
  'example.com/news/world/elections',
  'example.com/photos/holiday/day-3',
];

const CODE: Record<Stage, readonly string[]> = {
  one: [
    'shorten(long): id ← next id from the database counter',
    'code ← base62(id): divide by 62 again and again; the remainders are the digits',
    'store code → long URL in the database; reply with the short link',
    'redirect(code): read the database (there is no cache yet)',
    'every redirect is one database read',
    'reply 302 → long URL',
  ],
  cache: [
    'shorten(long): id ← next id from the database counter',
    'code ← base62(id): divide by 62 again and again; the remainders are the digits',
    'store code → long URL in the database; reply with the short link',
    'redirect(code): look in the cache first',
    'cache miss: read the database and keep the answer in the cache',
    'reply 302 → long URL',
  ],
  many: [
    'shorten(long): id ← next id from this server’s own range',
    'code ← base62(id): divide by 62 again and again; the remainders are the digits',
    'store code → long URL in the database; reply with the short link',
    'redirect(code): look in the shared cache first',
    'cache miss: read the database and keep the answer in the cache',
    'reply 302 → long URL',
  ],
};

const INTRO: Record<Stage, string> = {
  one: 'Stage 1 is the simplest design that works: one app server and one database. The database counter hands out ids, so two links can never get the same code.',
  cache:
    'Stage 2 puts a small cache in front of the database. Links are read far more often than they are made, and popular links are read again and again – the cache answers those from memory.',
  many: `Stage 3 puts a load balancer in front of ${SERVERS} app servers. Asking one shared counter for every new link would make it a bottleneck, so each server takes a block of ${RANGE} ids once and hands them out by itself.`,
};

/** Base-62 digits of an id, most significant first, with the divisions that made them. */
export function base62(id: number): { code: string; steps: string[] } {
  const steps: string[] = [];
  let code = '';
  let n = id;
  do {
    const q = Math.floor(n / 62);
    const r = n % 62;
    steps.push(`${n} = ${q} × 62 + ${r} → "${BASE62[r]}"`);
    code = BASE62[r] + code;
    n = q;
  } while (n > 0);
  return { code, steps };
}

export const URL_SHORTENER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'url-shortener',
  legend: [
    { state: 'active', label: 'Request on its way' },
    { state: 'new', label: 'New short link' },
    { state: 'found', label: 'Cache hit' },
    { state: 'swap', label: 'Cache miss → database' },
    { state: 'frontier', label: 'Busy machine' },
  ],
  fields: [
    {
      id: 'stage',
      label: 'Design stage',
      kind: 'choice',
      default: 'cache',
      options: [
        { id: 'one', label: '1 · One server' },
        { id: 'cache', label: '2 · + Cache' },
        { id: 'many', label: '3 · + Load balancer, many servers' },
      ],
    },
    { id: 'ratio', label: 'Redirects per new link', kind: 'number', default: '4', min: 1, max: 20 },
    { id: 'requests', label: 'Requests', kind: 'number', default: '12', min: 4, max: 24 },
    { id: 'firstId', label: 'First id', kind: 'number', default: '125000', min: 0, max: 999999999 },
    { id: 'cacheSize', label: 'Cache size (links)', kind: 'number', default: '2', min: 1, max: 6 },
    {
      id: 'seed',
      label: 'Seed (which links are clicked)',
      kind: 'number',
      default: '3',
      min: 1,
      max: 9999,
    },
  ],
  examples: [
    { label: 'No cache: every click hits the database', values: { stage: 'one', ratio: '5' } },
    {
      label: 'Many servers, id ranges',
      values: { stage: 'many', ratio: '3', requests: '16', firstId: '3843' },
    },
  ],
  help: 'Requests arrive one by one: every (ratio + 1)-th request shortens a new link, the others are clicks on links made earlier. Real services see about 100 clicks per new link.',
  code: (v) => CODE[stage(v['stage'])],
  random: (rand, v) => ({
    ...v,
    ratio: String(randomInt(rand, 1, 8)),
    requests: String(randomInt(rand, 6, 20)),
    firstId: String(randomInt(rand, 0, 5_000_000)),
    cacheSize: String(randomInt(rand, 1, 4)),
    seed: String(randomInt(rand, 1, 9999)),
  }),
  run: (v) => {
    const s = stage(v['stage']);
    const ratio = parseOneInt(v['ratio'], 'redirects per new link', 1, 20);
    const total = parseOneInt(v['requests'], 'the number of requests', 4, 24);
    const firstId = parseOneInt(v['firstId'], 'the first id', 0, 999_999_999);
    const cacheSize = parseOneInt(v['cacheSize'], 'the cache size', 1, 6);
    const rand = seededRandom(parseOneInt(v['seed'], 'the seed', 1, 9999));

    const servers = s === 'many' ? ['S1', 'S2', 'S3'] : ['S1'];
    const next = servers.map((_, k) => (s === 'many' ? firstId + k * RANGE : firstId));
    const rows: { code: string; long: string; id: number; server: string }[] = [];
    let cache: string[] = []; // most recently used first
    let digits: { chars: string[]; values: number[] } | null = null;
    let flying: Message[] = [];
    let busy = new Set<string>();
    let rowMark = -1;
    let rowTone: VisualState = 'new';
    let cacheMark = '';
    let cacheTone: VisualState = 'found';
    let writes = 0;
    let reads = 0;
    let hits = 0;
    let misses = 0;
    let dbReads = 0;
    let dbWrites = 0;
    const load = servers.map(() => 0);

    const hasCache = s !== 'one';
    const spots = inColumn(SERVERS, 100, 0, 80);
    const boxes = (): Box[] => {
      const tone = (id: string): VisualState | undefined => (busy.has(id) ? 'frontier' : undefined);
      const out: Box[] = [
        { id: 'U', x: s === 'many' ? -170 : -120, y: 0, label: 'users', round: true },
      ];
      if (s === 'many') {
        out.push({ id: 'LB', x: -40, y: 0, label: 'LB', width: 56, state: tone('LB') });
        servers.forEach((name, k) =>
          out.push({
            id: name,
            ...spots[k],
            label: name,
            width: 76,
            sub: `ids ${firstId + k * RANGE}–${firstId + (k + 1) * RANGE - 1}`,
            badge: `${load[k]} req`,
            state: tone(name),
          }),
        );
      } else
        out.push({
          id: 'S1',
          x: 40,
          y: 0,
          label: 'app S1',
          width: 76,
          badge: `${load[0]} req`,
          state: tone('S1'),
        });
      const right = s === 'many' ? 270 : 220;
      if (hasCache)
        out.push({
          id: 'cache',
          x: right,
          y: -70,
          label: 'cache',
          width: 76,
          sub: `${cache.length}/${cacheSize} links`,
          state: tone('cache'),
        });
      out.push({
        id: 'db',
        x: right,
        y: hasCache ? 70 : 0,
        label: 'database',
        width: 92,
        sub: `${rows.length} links`,
        state: tone('db'),
      });
      return out;
    };
    const links = (): Link[] => {
      const out: Link[] = [];
      if (s === 'many') {
        out.push({ from: 'U', to: 'LB', directed: true });
        for (const name of servers) {
          out.push({ from: 'LB', to: name, directed: true });
          if (hasCache) out.push({ from: name, to: 'cache' });
          out.push({ from: name, to: 'db' });
        }
      } else {
        out.push({ from: 'U', to: 'S1', directed: true });
        if (hasCache) out.push({ from: 'S1', to: 'cache' });
        out.push({ from: 'S1', to: 'db' });
      }
      return out;
    };

    const t = new SceneTracer(() => {
      const panels: ScenePanel[] = [
        clusterPanel('users → servers → cache and database', boxes(), links(), flying),
      ];
      if (digits)
        panels.push(
          cellsPanel(
            'id in base 62 (digit value under each character)',
            digits.chars,
            Object.fromEntries(digits.chars.map((_, i) => [i, 'new' as const])),
            [],
            digits.values.map(String),
          ),
        );
      if (hasCache)
        panels.push(
          cellsPanel(
            'cache (most recently used first)',
            cache.length ? cache : ['empty'],
            Object.fromEntries(cache.map((c, i) => [i, c === cacheMark ? cacheTone : undefined])),
          ),
        );
      panels.push(
        matrixPanel(
          'database: short code → long URL',
          rows.length
            ? rows.map((r) => [r.code, r.long, r.id, r.server])
            : [['–', 'no links yet', '–', '–']],
          (r) => (r === rowMark ? rowTone : undefined),
          { cols: ['code', 'URL', 'id', 'by'] },
        ),
      );
      return {
        chips: [
          { label: 'new links', value: writes },
          { label: 'redirects', value: reads },
          ...(hasCache ? [{ label: 'cache hits', value: `${hits}/${reads}` }] : []),
          { label: 'database reads', value: dbReads },
        ],
        panels,
      };
    });

    t.snap(
      `Goal: turn long web addresses into short links like sho.rt/${base62(firstId).code} and send every click on a short link to the long address quickly. ${INTRO[s]}`,
      -1,
      {
        stage: s === 'one' ? 1 : s === 'cache' ? 2 : 3,
        requests: total,
        'redirects per link': ratio,
      },
    );

    for (let i = 0; i < total; i++) {
      const k = i % servers.length;
      const server = servers[k];
      load[k]++;
      const via = s === 'many' ? ` The load balancer sends it to ${server} (round robin).` : '';
      const msg = (
        from: string,
        to: string,
        label: string,
        state: VisualState = 'active',
        at = 0.6,
      ) => (flying = [{ id: i, from, to, label, state, at }]);
      busy = new Set(s === 'many' ? ['LB', server] : [server]);
      digits = null;
      rowMark = -1;
      cacheMark = '';
      if (i % (ratio + 1) === 0) {
        // shorten
        writes++;
        const long = PAGES[(writes - 1) % PAGES.length];
        msg(s === 'many' ? 'LB' : 'U', server, `new`);
        t.snap(`Request ${i + 1}: a user wants a short link for ${long}.${via}`, 0, {
          request: i + 1,
          kind: 'shorten',
          server,
        });
        const id = next[k]++;
        const { code, steps } = base62(id);
        digits = { chars: code.split(''), values: code.split('').map((c) => BASE62.indexOf(c)) };
        if (s === 'many') {
          t.snap(
            `${server} takes the next id from its own range: ${id}. No other server can hand out this id, so nobody has to be asked. Base 62 (0–9, a–z, A–Z): ${steps.join('; ')}. Read the remainders backwards: "${code}".`,
            1,
            { id, code, digits: code.length },
          );
        } else {
          msg(server, 'db', 'id?');
          busy = new Set([server, 'db']);
          t.snap(
            `The database counter gives the next id: ${id}. Base 62 (0–9, a–z, A–Z): ${steps.join('; ')}. Read the remainders backwards: "${code}".`,
            1,
            { id, code, digits: code.length },
          );
        }
        rows.push({ code, long, id, server });
        dbWrites++;
        rowMark = rows.length - 1;
        rowTone = 'new';
        msg(server, 'db', code, 'new', 0.85);
        busy = new Set([server, 'db']);
        t.snap(
          `Store ${code} → ${long} in the database (write ${dbWrites}) and reply with the short link sho.rt/${code}. The code has only ${plural(code.length, 'character')} because each base-62 character holds one of 62 values.`,
          2,
          { code, 'database writes': dbWrites },
        );
        continue;
      }
      // redirect
      reads++;
      const target =
        rand() < 0.5 ? rows[rows.length - 1] : rows[randomInt(rand, 0, rows.length - 1)];
      msg(s === 'many' ? 'LB' : 'U', server, target.code);
      t.snap(`Request ${i + 1}: someone clicks sho.rt/${target.code}.${via}`, 3, {
        request: i + 1,
        kind: 'redirect',
        code: target.code,
        server,
      });
      const row = rows.indexOf(target);
      if (hasCache && cache.includes(target.code)) {
        hits++;
        cache = [target.code, ...cache.filter((c) => c !== target.code)];
        cacheMark = target.code;
        cacheTone = 'found';
        msg(server, 'cache', target.code, 'found', 0.85);
        busy = new Set([server, 'cache']);
        t.snap(
          `Cache hit: ${target.code} is in the cache, so the database is not asked at all. Reply 302 → ${target.long}. (302 "found elsewhere" instead of 301 "moved for good" makes the browser come back every time, so clicks can be counted.)`,
          5,
          { hits, misses, 'hit rate': `${Math.round((hits / reads) * 100)} %` },
        );
        continue;
      }
      misses += hasCache ? 1 : 0;
      dbReads++;
      rowMark = row;
      rowTone = hasCache ? 'swap' : 'found';
      msg(server, 'db', target.code, hasCache ? 'swap' : 'active', 0.85);
      busy = new Set([server, 'db']);
      let evicted = '';
      if (hasCache) {
        cache = [target.code, ...cache];
        if (cache.length > cacheSize) evicted = cache.pop()!;
        cacheMark = target.code;
        cacheTone = 'swap';
      }
      t.snap(
        hasCache
          ? `Cache miss: ${target.code} is not in the cache, so the database is read (read ${dbReads}). The answer is kept in the cache for the next click${evicted ? `; the cache is full (${cacheSize}), so the least recently used link ${evicted} is dropped` : ''}. Reply 302 → ${target.long}.`
          : `No cache: the database looks up ${target.code} (read ${dbReads}) and the server replies 302 → ${target.long}. A popular link costs a database read on every single click.`,
        4,
        hasCache
          ? {
              hits,
              misses,
              'hit rate': `${Math.round((hits / reads) * 100)} %`,
              'database reads': dbReads,
            }
          : { 'database reads': dbReads },
      );
    }
    flying = [];
    busy = new Set();
    digits = null;
    rowMark = -1;
    cacheMark = '';
    const advice =
      s === 'one'
        ? `All ${plural(reads, 'redirect')} went to the database. Popular links are read again and again – stage 2 adds a cache for them.`
        : s === 'cache'
          ? `The cache answered ${hits} of ${plural(reads, 'redirect')} (${reads ? Math.round((hits / reads) * 100) : 0} %), so the database did only ${plural(dbReads, 'read')}. Next limit: the single app server – stage 3 adds more servers behind a load balancer.`
          : `Requests per server: ${servers.map((n, k) => `${n} ${load[k]}`).join(', ')}. Each server made ids from its own block, so no id was handed out twice and no shared counter was asked per link. The cache answered ${hits} of ${plural(reads, 'redirect')}.`;
    return t.finish(
      `Done: ${plural(writes, 'new link')}, ${plural(reads, 'redirect')}, ${plural(dbWrites, 'database write')} and ${plural(dbReads, 'database read')}. ${advice} With 7 base-62 characters there are 62⁷ ≈ 3.5 trillion codes – enough for a very long time.`,
      5,
      {
        writes,
        reads,
        hits,
        misses,
        'database reads': dbReads,
        'database writes': dbWrites,
        codes: rows.map((r) => r.code).join(' '),
      },
    );
  },
};

function stage(text: string | undefined): Stage {
  return text === 'one' || text === 'many' ? text : 'cache';
}
