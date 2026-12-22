import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellsPanel, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { Message, clusterPanel } from './cluster';

type Mode = 'aside' | 'through' | 'back';

/** The keys of the little database; each starts as 10, 20, 30… */
const KEYS = ['a', 'b', 'c', 'd', 'e', 'f'];

export type CacheStep =
  | { readonly kind: 'read'; readonly key: string }
  | { readonly kind: 'write' | 'outside'; readonly key: string; readonly value: number }
  | { readonly kind: 'crash' };

const LINE = { hit: 1, miss: 2, write: 3, evict: 4, outside: 5, crash: 6 } as const;

const CODE: Record<Mode, readonly string[]> = {
  aside: [
    'read(k):',
    '  k in the cache: hit – return it',
    '  miss: the app reads database[k] and puts it in the cache',
    'write(k, v): database[k] ← v, then delete k from the cache',
    'cache full: drop the least recently used entry',
    'another service writes database[k]: the cache is not told',
    'cache crash: it restarts empty',
  ],
  through: [
    'read(k):',
    '  k in the cache: hit – return it',
    '  miss: the cache reads database[k] and keeps it',
    'write(k, v): cache[k] ← v and database[k] ← v, then answer',
    'cache full: drop the least recently used entry',
    'another service writes database[k]: the cache is not told',
    'cache crash: it restarts empty',
  ],
  back: [
    'read(k):',
    '  k in the cache: hit – return it',
    '  miss: the cache reads database[k] and keeps it',
    'write(k, v): cache[k] ← v, mark it dirty, answer at once',
    'cache full: drop the least recently used entry; if dirty, write it to the database first',
    'another service writes database[k]: the cache is not told',
    'cache crash: it restarts empty – dirty entries are gone',
  ],
};

const NAME: Record<Mode, string> = {
  aside: 'cache-aside',
  through: 'write-through',
  back: 'write-back',
};

const INTRO: Record<Mode, string> = {
  aside:
    'Cache-aside (lazy loading): the app asks the cache first and, on a miss, reads the database itself and stores the answer in the cache. A write goes to the database and simply deletes the cached copy.',
  through:
    'Write-through: every write goes into the cache and, before the app gets its answer, on into the database. Cache and database always agree, but each write waits for the database.',
  back: 'Write-back (write-behind): a write only changes the cache and marks the entry dirty. The database hears about it later, when the entry is evicted. Writes are fast – but a dirty entry lives only in the cache.',
};

const MORAL: Record<Mode, string> = {
  aside:
    'Cache-aside keeps the database right and the cache simple, but every write costs a database trip and the next read of that key a miss.',
  through:
    'Write-through keeps cache and database equal, at the price of a slower write that waits for both.',
  back: 'Write-back makes writes fast and saves database writes, but dirty entries die with the cache.',
};

interface Entry {
  readonly key: string;
  readonly value: number;
  /** Step number of the write this value came from (0 = the starting data). */
  readonly stamp: number;
  readonly dirty: boolean;
}

interface Version {
  readonly value: number;
  readonly stamp: number;
  readonly by: 'start' | 'app' | 'other';
}

/** Reads `r a, w a=5, x b=7, crash`. */
export function parseCacheSteps(text: string | undefined): CacheStep[] {
  const tokens = (text ?? '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!tokens.length) throw new InputError('Enter some steps first, e.g. r a, w a=5, r a.');
  if (tokens.length > 16)
    throw new InputError('Please use at most 16 steps so the animation stays readable.');
  return tokens.map((token): CacheStep => {
    const t = token.toLowerCase().replace(/\s+/g, ' ');
    if (t === 'crash') return { kind: 'crash' };
    const read = /^r ?([a-z])$/.exec(t);
    const write = /^([wx]) ?([a-z]) ?= ?(\d{1,2})$/.exec(t);
    const key = read?.[1] ?? write?.[2];
    if (!key)
      throw new InputError(
        `"${token}" is not a step. Write r a (read), w a=5 (write), x a=5 (another service writes the database) or crash.`,
      );
    if (!KEYS.includes(key))
      throw new InputError(`The database only has the keys a to f, so "${token}" cannot be used.`);
    if (read) return { kind: 'read', key };
    return { kind: write![1] === 'w' ? 'write' : 'outside', key, value: Number(write![3]) };
  });
}

const stepLabel = (s: CacheStep): string =>
  s.kind === 'crash'
    ? 'crash'
    : s.kind === 'read'
      ? `r ${s.key}`
      : `${s.kind === 'write' ? 'w' : 'x'} ${s.key}=${s.value}`;

export const CACHING_STRATEGIES: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'caching-strategies',
  legend: [
    { state: 'active', label: 'Current step / message' },
    { state: 'found', label: 'Cache hit' },
    { state: 'new', label: 'Just loaded or written' },
    { state: 'compare', label: 'Read from the database' },
    { state: 'frontier', label: 'Dirty: newest value only in the cache' },
    { state: 'removed', label: 'Stale or lost value' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Strategy',
      kind: 'choice',
      default: 'aside',
      options: [
        { id: 'aside', label: 'Cache-aside' },
        { id: 'through', label: 'Write-through' },
        { id: 'back', label: 'Write-back' },
      ],
    },
    {
      id: 'steps',
      label: 'Steps (r = read, w = write, x = other service, crash)',
      kind: 'text',
      default: 'r a, r b, r a, w a=5, r a, x b=7, r b, r c, w c=8, crash, r a, r c',
      placeholder: 'r a, w a=5, x b=7, crash',
    },
    { id: 'capacity', label: 'Cache size (entries)', kind: 'number', default: '2', min: 1, max: 4 },
  ],
  examples: [
    {
      label: 'Write-back cache crashes',
      values: { mode: 'back', steps: 'w a=1, w b=2, r a, crash, r a, r b', capacity: '2' },
    },
    {
      label: 'Stale after an outside write',
      values: { mode: 'aside', steps: 'r a, x a=7, r a, r a, w a=8, r a', capacity: '2' },
    },
  ],
  help: 'The database starts with a=10, b=20 … f=60. "x b=7" is another service writing the database directly, without telling the cache. Run the same steps with all three strategies and compare the counts.',
  code: (v) => CODE[mode(v['mode'])],
  random: (rand, v) => {
    const key = () => KEYS[randomInt(rand, 0, 3)];
    const steps = Array.from({ length: randomInt(rand, 7, 12) }, (): CacheStep => {
      const r = rand();
      if (r < 0.55) return { kind: 'read', key: key() };
      if (r < 0.85) return { kind: 'write', key: key(), value: randomInt(rand, 1, 9) };
      if (r < 0.95) return { kind: 'outside', key: key(), value: randomInt(rand, 1, 9) };
      return { kind: 'crash' };
    });
    return {
      ...v,
      steps: steps.map(stepLabel).join(', '),
      capacity: String(randomInt(rand, 1, 3)),
    };
  },
  run: (v) => {
    const m = mode(v['mode']);
    const steps = parseCacheSteps(v['steps']);
    const cap = parseOneInt(v['capacity'], 'the cache size', 1, 4);

    const db = new Map<string, Version>(
      KEYS.map((k, i) => [k, { value: (i + 1) * 10, stamp: 0, by: 'start' }]),
    );
    const latest = new Map(db);
    /** Most recently used first. */
    let cache: Entry[] = [];
    let hits = 0;
    let misses = 0;
    let dbReads = 0;
    let dbWrites = 0;
    let stale = 0;
    let lost = 0;
    let at = -1;
    const outcome: string[] = steps.map(() => '');
    const bad: boolean[] = steps.map(() => false);
    let flying: Message[] = [];
    let cacheMarks: Record<string, VisualState> = {};
    let dbMarks: Record<string, VisualState> = {};
    let crashed = false;

    const isStale = (key: string, stamp: number) => stamp < latest.get(key)!.stamp;
    const pendingIn = (key: string) =>
      cache.some((e) => e.key === key && e.dirty && !isStale(key, e.stamp));

    const cachePanel = (): CellsPanel => ({
      kind: 'cells',
      label: `cache (most recently used first, room for ${cap})`,
      size: 54,
      cells: [
        ...cache.map((e) => ({
          id: e.key,
          value: `${e.key}=${e.value}`,
          caption: e.dirty ? 'dirty' : 'clean',
          state: isStale(e.key, e.stamp)
            ? ('removed' as const)
            : (cacheMarks[e.key] ?? (e.dirty ? ('frontier' as const) : ('default' as const))),
        })),
        ...Array.from({ length: cap - cache.length }, (_, i) => ({
          id: `free${i}`,
          value: '',
          caption: 'free',
          empty: true,
        })),
      ],
    });

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'hits', value: hits },
        { label: 'misses', value: misses },
        { label: 'database writes', value: dbWrites },
        { label: 'stale reads', value: stale },
        { label: 'lost writes', value: lost },
      ],
      panels: [
        clusterPanel(
          `app, ${NAME[m]} cache and database`,
          [
            { id: 'app', x: 0, y: 0, label: 'app', width: 64 },
            {
              id: 'cache',
              x: 190,
              y: -80,
              label: 'cache',
              width: 76,
              sub: crashed ? 'restarted empty' : `${cache.length} / ${cap}`,
              state: crashed ? 'removed' : undefined,
            },
            { id: 'db', x: 380, y: 0, label: 'database', width: 96 },
            { id: 'other', x: 380, y: 130, label: 'other service', width: 120 },
          ],
          [
            { from: 'app', to: 'cache' },
            { from: 'app', to: 'db' },
            { from: 'cache', to: 'db' },
            { from: 'other', to: 'db', dashed: true },
          ],
          flying,
        ),
        cachePanel(),
        cellsPanel(
          'database',
          KEYS.map((k) => `${k}=${db.get(k)!.value}`),
          Object.fromEntries(
            KEYS.map((k, i): [number, VisualState | undefined] => {
              const behind = isStale(k, db.get(k)!.stamp);
              return [
                i,
                behind && !pendingIn(k)
                  ? 'removed'
                  : (dbMarks[k] ?? (behind ? 'frontier' : undefined)),
              ];
            }),
          ),
          [],
          KEYS.map((k) => {
            const behind = isStale(k, db.get(k)!.stamp);
            return behind ? (pendingIn(k) ? 'behind' : 'lost') : '';
          }),
        ),
        cellsPanel(
          'steps',
          steps.map(stepLabel),
          Object.fromEntries(
            steps.map((_, i): [number, VisualState | undefined] => [
              i,
              i === at ? 'active' : bad[i] ? 'removed' : outcome[i] === 'hit' ? 'found' : undefined,
            ]),
          ),
          at >= 0 ? [{ index: at, label: 'now', tone: 'active' }] : [],
          outcome,
        ),
      ],
    }));

    const counts = () => ({ hits, misses, 'database reads': dbReads, 'database writes': dbWrites });

    /** Makes room for a new key: drops the least recently used entry (writing it back if dirty). */
    const evict = (i: number): void => {
      const victim = cache[cache.length - 1];
      cache = cache.slice(0, -1);
      cacheMarks = {};
      if (!victim.dirty) {
        dbMarks = {};
        flying = [];
        t.snap(
          `The cache is full (${cap} of ${cap}), so the least recently used entry ${victim.key}=${victim.value} is dropped. It is clean – the database already has it or something newer – so nothing needs saving.`,
          LINE.evict,
          { evicted: victim.key, size: cache.length },
        );
        return;
      }
      const before = db.get(victim.key)!;
      const clobbers = before.stamp > victim.stamp;
      dbWrites++;
      if (clobbers) lost++;
      db.set(victim.key, { value: victim.value, stamp: victim.stamp, by: 'app' });
      dbMarks = { [victim.key]: clobbers ? 'removed' : 'new' };
      flying = [
        {
          id: `${i}:flush`,
          from: 'cache',
          to: 'db',
          label: `${victim.key}=${victim.value}`,
          state: clobbers ? 'removed' : 'frontier',
        },
      ];
      t.snap(
        `The cache is full (${cap} of ${cap}), so the least recently used entry ${victim.key}=${victim.value} must go. It is dirty – the database has never seen this value – so it is written there first (database writes: ${dbWrites}).${clobbers ? ` Careful: the database held ${victim.key}=${before.value}, written later by the other service. The older cached value overwrites it, so that newer write is lost (lost writes: ${lost}).` : ''}`,
        LINE.evict,
        { evicted: victim.key, 'database writes': dbWrites, lost },
      );
    };

    /** Puts a value at the front of the cache, evicting first when a new key does not fit. */
    const put = (i: number, entry: Entry): void => {
      if (!cache.some((e) => e.key === entry.key) && cache.length >= cap) evict(i);
      cache = [entry, ...cache.filter((e) => e.key !== entry.key)];
    };

    const read = (i: number, key: string): void => {
      const want = latest.get(key)!;
      const found = cache.find((e) => e.key === key);
      if (found) {
        cache = [found, ...cache.filter((e) => e !== found)];
        hits++;
        bad[i] = isStale(key, found.stamp);
        if (bad[i]) stale++;
        outcome[i] = bad[i] ? 'stale' : 'hit';
        cacheMarks = { [key]: bad[i] ? 'removed' : 'found' };
        dbMarks = {};
        flying = [
          {
            id: `${i}:answer`,
            from: 'cache',
            to: 'app',
            label: `${key}=${found.value}`,
            state: bad[i] ? 'removed' : 'found',
          },
        ];
        t.snap(
          `Read ${key}: it is in the cache – a hit, answered from memory without a database trip (hits: ${hits}).${bad[i] ? ` But the answer ${key}=${found.value} is stale: ${who(want)} wrote ${key}=${want.value} later, and the cache was never told (stale reads: ${stale}).` : ` The answer is ${key}=${found.value}.`}`,
          LINE.hit,
          { key, value: found.value, ...counts(), stale },
        );
        return;
      }
      misses++;
      dbReads++;
      const d = db.get(key)!;
      const reader = m === 'aside' ? 'app' : 'cache';
      cacheMarks = {};
      dbMarks = { [key]: 'compare' };
      flying = [
        { id: `${i}:load`, from: 'db', to: reader, label: `${key}=${d.value}`, state: 'compare' },
      ];
      t.snap(
        `Read ${key}: not in the cache – a miss (misses: ${misses}). ${m === 'aside' ? 'The app itself' : 'The cache (read-through)'} fetches ${key}=${d.value} from the database: the slow trip a cache is meant to save (database reads: ${dbReads}).`,
        LINE.miss,
        { key, value: d.value, ...counts() },
      );
      put(i, { key, value: d.value, stamp: d.stamp, dirty: false });
      bad[i] = isStale(key, d.stamp);
      if (bad[i]) stale++;
      outcome[i] = bad[i] ? 'stale' : 'miss';
      cacheMarks = { [key]: 'new' };
      dbMarks = {};
      flying = [
        m === 'aside'
          ? { id: `${i}:keep`, from: 'app', to: 'cache', label: `${key}=${d.value}`, state: 'new' }
          : { id: `${i}:keep`, from: 'cache', to: 'app', label: `${key}=${d.value}`, state: 'new' },
      ];
      t.snap(
        `${key}=${d.value} is now kept in the cache (${cache.length} of ${cap}), so the next read of ${key} can be a hit.${bad[i] ? ` But the value is stale: the latest write was ${key}=${want.value}, and it never reached the database (stale reads: ${stale}).` : ''}`,
        LINE.miss,
        { key, value: d.value, size: cache.length, stale },
      );
    };

    const write = (i: number, key: string, value: number): void => {
      const stamp = i + 1;
      latest.set(key, { value, stamp, by: 'app' });
      outcome[i] = 'write';
      if (m === 'aside') {
        dbWrites++;
        db.set(key, { value, stamp, by: 'app' });
        const old = cache.find((e) => e.key === key);
        cache = cache.filter((e) => e.key !== key);
        cacheMarks = {};
        dbMarks = { [key]: 'new' };
        flying = [
          { id: `${i}:write`, from: 'app', to: 'db', label: `${key}=${value}`, state: 'new' },
          ...(old
            ? [
                {
                  id: `${i}:del`,
                  from: 'app',
                  to: 'cache',
                  label: `del ${key}`,
                  state: 'removed' as const,
                },
              ]
            : []),
        ];
        t.snap(
          `Write ${key}=${value}: the app writes the database (database writes: ${dbWrites}) and then ${old ? `deletes ${key} from the cache, so no reader can get the old ${key}=${old.value}. The next read of ${key} misses and loads ${value}.` : `would delete ${key} from the cache – but ${key} is not cached, so there is nothing to delete.`}`,
          LINE.write,
          { key, value, 'database writes': dbWrites },
        );
        return;
      }
      put(i, { key, value, stamp, dirty: m === 'back' });
      cacheMarks = { [key]: m === 'back' ? 'frontier' : 'new' };
      if (m === 'through') {
        dbWrites++;
        db.set(key, { value, stamp, by: 'app' });
        dbMarks = { [key]: 'new' };
        flying = [
          { id: `${i}:write`, from: 'app', to: 'cache', label: `${key}=${value}`, state: 'new' },
          { id: `${i}:pass`, from: 'cache', to: 'db', label: `${key}=${value}`, state: 'new' },
        ];
        t.snap(
          `Write ${key}=${value}: the cache stores it and passes it straight on to the database before the app gets its answer (database writes: ${dbWrites}). Both now agree – the price is that the write waits for the database.`,
          LINE.write,
          { key, value, 'database writes': dbWrites },
        );
        return;
      }
      dbMarks = {};
      flying = [
        { id: `${i}:write`, from: 'app', to: 'cache', label: `${key}=${value}`, state: 'frontier' },
      ];
      const dirty = cache.filter((e) => e.dirty).length;
      t.snap(
        `Write ${key}=${value}: the cache stores it, marks it dirty and answers at once – the database still says ${key}=${db.get(key)!.value}. Fast, and repeated writes of ${key} cost no database trip; ${plural(dirty, 'dirty entry', 'dirty entries')} now ${dirty === 1 ? 'exists' : 'exist'} only in the cache.`,
        LINE.write,
        { key, value, dirty },
      );
    };

    const outside = (i: number, key: string, value: number): void => {
      const stamp = i + 1;
      latest.set(key, { value, stamp, by: 'other' });
      db.set(key, { value, stamp, by: 'other' });
      const cached = cache.find((e) => e.key === key);
      outcome[i] = cached ? 'stale copy' : 'db only';
      cacheMarks = {};
      dbMarks = { [key]: 'new' };
      flying = [
        { id: `${i}:other`, from: 'other', to: 'db', label: `${key}=${value}`, state: 'new' },
      ];
      t.snap(
        `Another service writes ${key}=${value} straight into the database, and nobody tells the cache. ${cached ? `The cache still holds ${key}=${cached.value}, so from now on that copy is stale.${cached.dirty ? ' Worse, it is dirty: when it is written back it will overwrite this newer value.' : ''}` : `${key} is not cached, so no harm is done: the next read of ${key} loads ${value}.`}`,
        LINE.outside,
        { key, value },
      );
    };

    const crash = (i: number): void => {
      const dirty = cache.filter((e) => e.dirty);
      lost += dirty.length;
      const had = cache.length;
      cache = [];
      crashed = true;
      outcome[i] = dirty.length ? `lost ${dirty.length}` : 'cold';
      bad[i] = dirty.length > 0;
      cacheMarks = {};
      dbMarks = {};
      flying = [];
      t.snap(
        `The cache server crashes and restarts empty (it held ${plural(had, 'entry', 'entries')}). ${dirty.length ? `${dirty.map((e) => `${e.key}=${e.value}`).join(', ')} ${dirty.length === 1 ? 'was dirty and had' : 'were dirty and had'} never reached the database: ${dirty.length === 1 ? 'that write is' : 'those writes are'} lost for good (lost writes: ${lost}).` : `${m === 'back' ? 'No entry was dirty, so' : 'Every write was already in the database, so'} nothing is lost – the next reads simply miss until the cache warms up again.`}`,
        LINE.crash,
        { lost, size: 0 },
      );
    };

    t.snap(
      `Goal: see how a cache in front of a slow database answers ${plural(steps.length, 'step')}, and what it costs. ${INTRO[m]} The cache has room for ${plural(cap, 'entry', 'entries')}; when it is full, the least recently used one is dropped.`,
      -1,
      { strategy: NAME[m], capacity: cap, steps: steps.length },
    );
    steps.forEach((s, i) => {
      at = i;
      if (s.kind !== 'crash') crashed = false;
      if (s.kind === 'read') read(i, s.key);
      else if (s.kind === 'write') write(i, s.key, s.value);
      else if (s.kind === 'outside') outside(i, s.key, s.value);
      else crash(i);
    });

    at = -1;
    flying = [];
    cacheMarks = {};
    dbMarks = {};
    const reads = hits + misses;
    const pending = cache.filter((e) => e.dirty).length;
    const outsideStale = steps.some((s) => s.kind === 'outside') && stale > 0;
    return t.finish(
      `Done with ${NAME[m]}: ${reads ? `${plural(hits, 'hit')} and ${plural(misses, 'miss', 'misses')} (hit rate ${Math.round((100 * hits) / reads)} %)` : 'no reads'}, ${plural(dbReads, 'database read')} and ${plural(dbWrites, 'database write')}. ${stale ? `${plural(stale, 'read')} returned stale data` : 'No read returned stale data'}${lost ? ` and ${plural(lost, 'write')} ${lost === 1 ? 'was' : 'were'} lost` : ''}.${pending ? ` ${plural(pending, 'dirty entry', 'dirty entries')} still ${pending === 1 ? 'waits' : 'wait'} in the cache for ${pending === 1 ? 'its' : 'their'} database write.` : ''} ${MORAL[m]}${outsideStale ? ' Data changed behind the cache’s back stays stale until it is evicted – real systems add a time to live (TTL) or send invalidation messages.' : ''}`,
      -1,
      { ...counts(), stale, lost, 'dirty waiting': pending },
    );
  },
};

function who(v: Version): string {
  return v.by === 'other' ? 'the other service' : 'the app';
}

function mode(text: string | undefined): Mode {
  return text === 'through' || text === 'back' ? text : 'aside';
}
