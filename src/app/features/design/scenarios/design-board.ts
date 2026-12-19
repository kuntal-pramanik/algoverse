import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, matrixPanel } from '../../../ui/scene-view/scene';
import { Box, Link, clusterPanel, inColumn } from './cluster';

export interface BoardCapacities {
  readonly lb: number;
  readonly app: number;
  readonly cache: number;
  readonly db: number;
}

export interface BoardSetup {
  /** Requests per second arriving at the system. */
  load: number;
  /** Share of reads in %. */
  reads: number;
  lbs: number;
  apps: number;
  /** Cache hit rate in %; 0 = no cache. */
  hit: number;
  replicas: number;
}

export interface TierLoad {
  readonly id: 'lb' | 'app' | 'cache' | 'leader' | 'replica';
  readonly name: string;
  readonly count: number;
  /** Requests per second reaching one instance. */
  readonly load: number;
  /** Requests per second one instance can handle. */
  readonly cap: number;
  readonly util: number;
  /** The total load at which this tier is exactly full. */
  readonly maxLoad: number;
}

export interface BoardReport {
  readonly reads: number;
  readonly writes: number;
  readonly dbReads: number;
  readonly tiers: readonly TierLoad[];
  readonly bottleneck: TierLoad;
  readonly throughput: number;
}

/** Load, utilisation and limit of every tier for a setup. */
export function analyse(s: BoardSetup, caps: BoardCapacities): BoardReport {
  const reads = (s.load * s.reads) / 100;
  const writes = s.load - reads;
  const dbReads = (reads * (100 - s.hit)) / 100;
  const tier = (
    id: TierLoad['id'],
    name: string,
    count: number,
    load: number,
    cap: number,
  ): TierLoad => {
    const util = load / cap;
    return { id, name, count, load, cap, util, maxLoad: util > 0 ? s.load / util : Infinity };
  };
  const tiers: TierLoad[] = [
    tier('lb', 'load balancer', s.lbs, s.load / s.lbs, caps.lb),
    tier('app', 'app server', s.apps, s.load / s.apps, caps.app),
  ];
  if (s.hit > 0) tiers.push(tier('cache', 'cache', 1, reads, caps.cache));
  tiers.push(tier('leader', 'database leader', 1, writes + (s.replicas ? 0 : dbReads), caps.db));
  if (s.replicas)
    tiers.push(tier('replica', 'read replica', s.replicas, dbReads / s.replicas + writes, caps.db));
  const bottleneck = tiers.reduce((a, b) => (b.util > a.util ? b : a));
  return {
    reads,
    writes,
    dbReads,
    tiers,
    bottleneck,
    throughput: Math.min(s.load, bottleneck.maxLoad),
  };
}

/** Whole number with thousands separators. */
export const fmt = (v: number): string =>
  Number.isFinite(v) ? String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '∞';
const pct = (u: number): number => Math.round(u * 100);
const toneOf = (u: number): VisualState => (u > 1 ? 'removed' : u >= 0.8 ? 'pivot' : 'sorted');

const LIMITS = {
  load: [1, 1_000_000],
  reads: [0, 100],
  app: [1, 10],
  cache: [0, 99],
  replicas: [0, 5],
  lb: [1, 4],
} as const;

export class BoardMachine implements Machine {
  readonly setup: BoardSetup = { load: 1000, reads: 90, lbs: 1, apps: 1, hit: 0, replicas: 0 };
  private focus: TierLoad['id'] | '' = '';

  constructor(private readonly caps: BoardCapacities) {}

  report(): BoardReport {
    return analyse(this.setup, this.caps);
  }

  view(): Scene {
    const s = this.setup;
    const rep = this.report();
    const by = new Map(rep.tiers.map((x) => [x.id, x]));
    const look = (id: TierLoad['id']) => {
      const x = by.get(id)!;
      return {
        sub: `${fmt(x.load)} / ${fmt(x.cap)} per s`,
        badge: `${pct(x.util)} %`,
        state: (this.focus === id ? 'active' : toneOf(x.util)) as VisualState,
      };
    };
    const lbSpots = inColumn(s.lbs, -110, 0, 72);
    const appSpots = inColumn(s.apps, 20, 0, Math.min(66, 440 / s.apps));
    const dbSpots = inColumn(1 + s.replicas, 290, 40, 70);
    const boxes: Box[] = [
      { id: 'client', x: -230, y: 0, label: 'users', round: true, sub: `${fmt(s.load)} req/s` },
      ...lbSpots.map((p, i) => ({
        id: `lb${i}`,
        ...p,
        label: `LB ${i + 1}`,
        width: 92,
        ...look('lb'),
      })),
      ...appSpots.map((p, i) => ({
        id: `app${i}`,
        ...p,
        label: `app ${i + 1}`,
        width: 104,
        ...look('app'),
      })),
      ...(s.hit > 0
        ? [
            {
              id: 'cache',
              x: 160,
              y: -150,
              label: `cache ${s.hit} % hits`,
              width: 128,
              ...look('cache'),
            },
          ]
        : []),
      { id: 'leader', ...dbSpots[0], label: 'DB leader', width: 116, ...look('leader') },
      ...dbSpots.slice(1).map((p, i) => ({
        id: `rep${i}`,
        ...p,
        label: `replica ${i + 1}`,
        width: 116,
        ...look('replica'),
      })),
    ];
    const links: Link[] = [];
    for (let i = 0; i < s.lbs; i++) {
      links.push({ from: 'client', to: `lb${i}`, directed: true });
      for (let a = 0; a < s.apps; a++)
        links.push({ from: `lb${i}`, to: `app${a}`, directed: true });
    }
    for (let a = 0; a < s.apps; a++) {
      if (s.hit > 0) links.push({ from: `app${a}`, to: 'cache', directed: true });
      links.push({ from: `app${a}`, to: 'leader', directed: true });
      if (s.hit === 0)
        for (let r = 0; r < s.replicas; r++)
          links.push({ from: `app${a}`, to: `rep${r}`, directed: true });
    }
    for (let r = 0; r < s.replicas; r++) {
      links.push({
        from: 'leader',
        to: `rep${r}`,
        dashed: true,
        label: r === 0 ? 'copies writes' : undefined,
      });
      if (s.hit > 0)
        links.push({
          from: 'cache',
          to: `rep${r}`,
          directed: true,
          label: r === 0 ? 'misses' : undefined,
        });
    }
    return {
      chips: [
        { label: 'load', value: `${fmt(s.load)} req/s` },
        { label: 'reads : writes', value: `${s.reads} : ${100 - s.reads}` },
        { label: 'throughput', value: `${fmt(rep.throughput)} req/s` },
        { label: 'bottleneck', value: rep.bottleneck.name },
      ],
      panels: [
        clusterPanel(
          'the design (users → load balancers → app servers → cache → database)',
          boxes,
          links,
          [],
          22,
        ),
        {
          kind: 'bars',
          label: 'utilisation per instance (%; over 100 = overloaded)',
          max: Math.max(100, ...rep.tiers.map((x) => pct(x.util))),
          bars: rep.tiers.map((x, i) => ({
            id: i,
            value: pct(x.util),
            caption: x.name,
            state: this.focus === x.id ? 'active' : toneOf(x.util),
          })),
        },
        matrixPanel(
          'tiers (load, capacity and max per instance, in req/s)',
          rep.tiers.map((x) => [
            x.count,
            fmt(x.load),
            fmt(x.cap),
            `${pct(x.util)} %`,
            fmt(x.maxLoad),
          ]),
          (r) => (this.focus === rep.tiers[r].id ? 'active' : toneOf(rep.tiers[r].util)),
          {
            rows: rep.tiers.map((x) => x.name),
            cols: ['count', 'load', 'cap', 'use %', 'max/s'],
          },
        ),
      ],
    };
  }

  op(id: string, value: string): Frame<Scene>[] {
    const s = this.setup;
    let change: string;
    if (id === 'check') change = 'Check the design as it is.';
    else {
      const key = id as keyof typeof LIMITS;
      if (!Object.hasOwn(LIMITS, key)) throw new InputError(`Unknown operation "${id}".`);
      const [lo, hi] = LIMITS[key];
      const what = {
        load: 'the load in requests per second',
        reads: 'the share of reads in %',
        app: 'the number of app servers',
        cache: 'the cache hit rate in % (0 = no cache)',
        replicas: 'the number of read replicas',
        lb: 'the number of load balancers',
      }[key];
      const n = parseOneInt(value, what, lo, hi);
      if (key === 'load') {
        change = `The load changes from ${fmt(s.load)} to ${fmt(n)} requests per second.`;
        s.load = n;
      } else if (key === 'reads') {
        change = `Now ${n} % of the requests are reads and ${100 - n} % are writes.`;
        s.reads = n;
      } else if (key === 'app') {
        change = `${n > s.apps ? 'Add' : n < s.apps ? 'Remove' : 'Keep'} app servers: ${s.apps} → ${n}. They are stateless, so any of them can serve any request.`;
        s.apps = n;
      } else if (key === 'cache') {
        change =
          n === 0
            ? 'Remove the cache: every read goes to the database again.'
            : `${s.hit ? 'Change the cache' : 'Add a cache'}: ${n} % of reads are answered from memory, only ${100 - n} % reach the database.`;
        s.hit = n;
      } else if (key === 'replicas') {
        change = `Read replicas: ${s.replicas} → ${n}.${n ? ' They share the reads, but every replica must also apply every write the leader copies to it.' : ' All reads go back to the leader.'}`;
        s.replicas = n;
      } else {
        change = `Load balancers: ${s.lbs} → ${n}. DNS spreads the users over them.`;
        s.lbs = n;
      }
    }
    return this.walk(change, 0);
  }

  private walk(change: string, line: number): Frame<Scene>[] {
    const t = new SceneTracer(() => this.view());
    const s = this.setup;
    const rep = this.report();
    this.focus = '';
    t.snap(change, line, {
      load: s.load,
      reads: `${s.reads} %`,
      apps: s.apps,
      'hit rate': `${s.hit} %`,
      replicas: s.replicas,
    });
    for (const x of rep.tiers) {
      this.focus = x.id;
      const each = x.count > 1 ? ` ÷ ${x.count} = ${fmt(x.load)} each` : '';
      let how: string;
      let codeLine: number;
      if (x.id === 'lb' || x.id === 'app') {
        how = `The ${x.name}${x.count > 1 ? 's get' : ' gets'} every request: ${fmt(s.load)} req/s${each}.`;
        codeLine = 1;
      } else if (x.id === 'cache') {
        how = `Reads go to the cache first: ${s.reads} % of ${fmt(s.load)} = ${fmt(rep.reads)} req/s. Writes (${fmt(rep.writes)} req/s) skip it. ${s.hit} % are hits, so only ${fmt(rep.reads)} × ${100 - s.hit} % = ${fmt(rep.dbReads)} reads/s go on to the database.`;
        codeLine = 2;
      } else if (x.id === 'leader') {
        how = s.replicas
          ? `The leader takes only the writes: ${fmt(rep.writes)} req/s.`
          : `The leader takes all writes (${fmt(rep.writes)}) and all database reads (${fmt(rep.dbReads)}): ${fmt(x.load)} req/s.`;
        codeLine = 3;
      } else {
        how = `The replicas share the database reads – ${fmt(rep.dbReads)} ÷ ${s.replicas} = ${fmt(rep.dbReads / s.replicas)} each – and each one also applies all ${fmt(rep.writes)} writes: ${fmt(x.load)} req/s per replica.`;
        codeLine = 3;
      }
      t.snap(
        `${how} Utilisation = ${fmt(x.load)} ÷ ${fmt(x.cap)} = ${pct(x.util)} %${x.util > 1 ? ' – overloaded!' : x.util >= 0.8 ? ' – close to its limit.' : '.'}`,
        codeLine,
        {
          tier: x.name,
          'load/instance': fmt(x.load),
          capacity: fmt(x.cap),
          utilisation: `${pct(x.util)} %`,
        },
      );
    }
    const b = rep.bottleneck;
    this.focus = b.id;
    const over = b.util > 1;
    t.snap(
      over
        ? `The busiest tier is the ${b.name} at ${pct(b.util)} %: it is full at ${fmt(b.maxLoad)} req/s (${fmt(s.load)} ÷ ${pct(b.util)} %), so the whole system serves only ${fmt(rep.throughput)} of the ${fmt(s.load)} req/s – the rest wait or fail. A chain is only as strong as its weakest link.`
        : `Everything fits. The busiest tier is the ${b.name} at ${pct(b.util)} %; it will be the first to break when the load grows past ${fmt(b.maxLoad)} req/s.`,
      5,
      { bottleneck: b.name, utilisation: `${pct(b.util)} %`, throughput: fmt(rep.throughput) },
    );
    this.focus = '';
    const also = rep.tiers
      .filter((x) => x !== b && x.util > 1)
      .map((x) => `${x.name} ${pct(x.util)} %`);
    return t.finish(
      over
        ? `Bottleneck: ${this.advice(rep)}${also.length ? ` Also overloaded: ${also.join(', ')} – fixing the bottleneck moves the problem there.` : ''}`
        : `All ${fmt(s.load)} req/s are served. When the load grows, the ${b.name} tier fills up first (at ${fmt(b.maxLoad)} req/s) – that is where to add capacity next.`,
      5,
      {
        throughput: Math.round(rep.throughput),
        bottleneck: b.id,
        utilisation: pct(b.util),
      },
    );
  }

  /** What to add next, for the bottleneck tier. */
  advice(rep: BoardReport): string {
    const s = this.setup;
    const c = this.caps;
    const b = rep.bottleneck;
    if (b.id === 'lb') {
      const need = Math.ceil(s.load / c.lb);
      return need <= LIMITS.lb[1]
        ? `the load balancer. ${need} would carry ${fmt(s.load)} req/s (${fmt(s.load)} ÷ ${fmt(c.lb)}, rounded up).`
        : `the load balancer. Even ${LIMITS.lb[1]} are not enough here – buy bigger ones.`;
    }
    if (b.id === 'app') {
      const need = Math.ceil(s.load / c.app);
      return need <= LIMITS.app[1]
        ? `the app servers. ${need} would carry ${fmt(s.load)} req/s (${fmt(s.load)} ÷ ${fmt(c.app)}, rounded up).`
        : `the app servers. You would need ${need}, more than this board allows – make each one faster.`;
    }
    if (b.id === 'cache')
      return `the cache itself: one node cannot take ${fmt(rep.reads)} reads/s. Split it over more nodes or give it more capacity.`;
    if (b.id === 'leader') {
      if (!s.replicas && rep.dbReads > rep.writes)
        return `the database leader, and most of its work is reads (${fmt(rep.dbReads)} of ${fmt(b.load)}). ${s.hit ? 'Raise the cache hit rate' : 'Add a cache'} or read replicas to take reads off it.`;
      return `the database leader, because of the writes (${fmt(rep.writes)} req/s). Caches and replicas do not help with writes: shard the data so that several leaders each take a part.`;
    }
    if (rep.writes >= c.db)
      return `the read replicas – but each one must apply all ${fmt(rep.writes)} writes/s, which alone fills it. More replicas cannot help: shard the data.`;
    const need = Math.ceil(rep.dbReads / (c.db - rep.writes));
    return need <= LIMITS.replicas[1]
      ? `the read replicas. ${need} would do: ${fmt(rep.dbReads)} reads ÷ ${need} + ${fmt(rep.writes)} writes ≤ ${fmt(c.db)} each.${s.hit ? '' : ' A cache would be cheaper still.'}`
      : `the read replicas. You would need ${need}; ${s.hit ? 'raise the cache hit rate' : 'add a cache'} first.`;
  }
}

export const DESIGN_BOARD: StructureScenario = {
  kind: 'structure',
  topicId: 'design-board',
  legend: [
    { state: 'active', label: 'Tier being worked out' },
    { state: 'sorted', label: 'Below 80 % busy' },
    { state: 'pivot', label: '80–100 % busy' },
    { state: 'removed', label: 'Overloaded (over 100 %)' },
  ],
  fields: [
    {
      id: 'lbCap',
      label: 'Load balancer capacity (req/s)',
      kind: 'number',
      default: '20000',
      min: 100,
      max: 1000000,
    },
    {
      id: 'appCap',
      label: 'App server capacity (req/s)',
      kind: 'number',
      default: '500',
      min: 10,
      max: 100000,
    },
    {
      id: 'cacheCap',
      label: 'Cache capacity (req/s)',
      kind: 'number',
      default: '20000',
      min: 100,
      max: 1000000,
    },
    {
      id: 'dbCap',
      label: 'Database capacity (req/s)',
      kind: 'number',
      default: '1000',
      min: 10,
      max: 100000,
    },
  ],
  help: 'Each button sets one block: type the number first. The board works out the load on every machine; the slowest tier decides what the whole system can serve.',
  ops: [
    { id: 'load', label: 'Set load (req/s)', needsValue: true },
    { id: 'app', label: 'App servers', needsValue: true },
    { id: 'cache', label: 'Cache hit %', needsValue: true },
    { id: 'replicas', label: 'Read replicas', needsValue: true },
    { id: 'reads', label: 'Reads %', needsValue: true },
    { id: 'lb', label: 'Load balancers', needsValue: true },
    { id: 'check', label: 'Find the bottleneck', read: true },
  ],
  valueLabel: 'Number',
  valuePlaceholder: '2000',
  code: Object.fromEntries(
    (
      [
        ['load', 'load ← the new number of requests per second'],
        ['app', 'app servers ← n (each takes an equal share)'],
        ['cache', 'cache hit rate ← h % (0 removes the cache)'],
        ['replicas', 'read replicas ← k'],
        ['reads', 'reads ← r % of the requests, writes ← the rest'],
        ['lb', 'load balancers ← n'],
        ['check', 'look at the design as it is'],
      ] as const
    ).map(([op, first]) => [
      op,
      [
        first,
        'load balancers and app servers get every request, split over their instances',
        'reads go to the cache; only misses reach the database: R × (1 − hit rate)',
        'writes go to the leader; each replica applies them too and shares the reads',
        'utilisation = load per instance ÷ capacity per instance',
        'throughput = min(load, the load the busiest tier can carry) – that tier is the bottleneck',
      ],
    ]),
  ),
  initial: [['load', '2000']],
  randomValue: (rand) => String(randomInt(rand, 1, 40) * 250),
  create: (v) =>
    new BoardMachine({
      lb: parseOneInt(v['lbCap'], 'the load balancer capacity', 100, 1_000_000),
      app: parseOneInt(v['appCap'], 'the app server capacity', 10, 100_000),
      cache: parseOneInt(v['cacheCap'], 'the cache capacity', 100, 1_000_000),
      db: parseOneInt(v['dbCap'], 'the database capacity', 10, 100_000),
    }),
};
