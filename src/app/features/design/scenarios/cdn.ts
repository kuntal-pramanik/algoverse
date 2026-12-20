import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellsPanel, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { Box, Link, Message, clusterPanel } from './cluster';

/** Fixed work per request: the user's own network and the server (ms). */
const BASE_MS = 20;
/** Distance from a user to the edge server in their city (km). */
const EDGE_KM = 300;
/** Seconds between two requests. */
const GAP = 10;

interface City {
  readonly id: string;
  readonly name: string;
  /** Distance to the origin in London (km, as the crow flies). */
  readonly km: number;
  readonly user: { readonly x: number; readonly y: number };
  /** Position of the city's edge server; London has none – the origin is right there. */
  readonly edge?: { readonly x: number; readonly y: number };
}

const CITIES: readonly City[] = [
  { id: 'L', name: 'London', km: 20, user: { x: -120, y: 110 } },
  { id: 'N', name: 'New York', km: 5570, user: { x: -330, y: 150 }, edge: { x: -330, y: 10 } },
  { id: 'T', name: 'Tokyo', km: 9560, user: { x: 470, y: -70 }, edge: { x: 310, y: -70 } },
  { id: 'S', name: 'Sydney', km: 16990, user: { x: 470, y: 120 }, edge: { x: 310, y: 120 } },
];
const city = (id: string): City => CITIES.find((c) => c.id === id)!;

/** Round trip over a distance: light in fibre covers about 200 km per ms, so 1 ms per 100 km. */
export const roundTrip = (km: number): number => Math.round(km / 100);

export interface CdnRequest {
  readonly city: string;
  readonly file: string;
}

type Kind = 'hit' | 'miss' | 'expired' | 'direct';

interface Served {
  readonly kind: Kind;
  readonly ms: number;
  /** For an expired copy: when it was fetched and when it ran out. */
  readonly fetched?: number;
  readonly expired?: number;
}

/** Latency of every request, with or without edge caches. */
export function serveAll(reqs: readonly CdnRequest[], cdn: boolean, ttl: number): Served[] {
  const caches = new Map<string, Map<string, { fetched: number; until: number }>>();
  return reqs.map((r, i) => {
    const c = city(r.city);
    const now = i * GAP;
    if (!cdn || !c.edge) return { kind: 'direct', ms: BASE_MS + roundTrip(c.km) };
    const cache = caches.get(c.id) ?? new Map<string, { fetched: number; until: number }>();
    caches.set(c.id, cache);
    const copy = cache.get(r.file);
    if (copy && now < copy.until) return { kind: 'hit', ms: BASE_MS + roundTrip(EDGE_KM) };
    cache.set(r.file, { fetched: now, until: now + ttl });
    const ms = BASE_MS + roundTrip(EDGE_KM) + roundTrip(c.km);
    return copy
      ? { kind: 'expired', ms, fetched: copy.fetched, expired: copy.until }
      : { kind: 'miss', ms };
  });
}

export function parseRequests(text: string | undefined): CdnRequest[] {
  const tokens = (text ?? '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!tokens.length) throw new InputError('Enter some requests first, e.g. T:logo, S:logo.');
  if (tokens.length > 16)
    throw new InputError('Please use at most 16 requests so the animation stays readable.');
  return tokens.map((token) => {
    const m = /^([a-z])\s*[:\s]\s*([a-z][a-z0-9]{0,7})$/i.exec(token);
    if (!m)
      throw new InputError(
        `"${token}" is not a request. Write city:file, e.g. T:logo (L London, N New York, T Tokyo, S Sydney).`,
      );
    const id = m[1].toUpperCase();
    if (!CITIES.some((c) => c.id === id))
      throw new InputError(
        `"${m[1]}" is not a city here. Use L (London), N (New York), T (Tokyo) or S (Sydney).`,
      );
    return { city: id, file: m[2].toLowerCase() };
  });
}

const CODE_ON = [
  'request(user, file) at time t:',
  '  user near the origin: send it there   ▸ no edge is closer',
  '  the nearest edge has a copy and t < its expiry: hit, send it back',
  '  else: the edge fetches the file from the origin (the long trip)',
  '  the edge keeps the copy until t + TTL and sends it to the user',
  'latency = 20 ms + round trips (1 ms per 100 km)',
];
const CODE_OFF = [
  'request(user, file) at time t:',
  '  send it to the origin, wherever the user is',
  'latency = 20 ms + round trip (1 ms per 100 km)',
];

const km = (n: number): string => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} km`;

export const CDN: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'cdn',
  legend: [
    { state: 'active', label: 'Request on its way' },
    { state: 'found', label: 'Hit at the edge' },
    { state: 'frontier', label: 'Miss: fetched from the origin' },
    { state: 'removed', label: 'Copy too old (TTL over)' },
    { state: 'new', label: 'Fresh copy just stored' },
    { state: 'muted', label: 'Edge not used' },
  ],
  fields: [
    {
      id: 'cdn',
      label: 'Content delivery network',
      kind: 'choice',
      default: 'on',
      options: [
        { id: 'on', label: 'With edge servers' },
        { id: 'off', label: 'Origin only' },
      ],
    },
    {
      id: 'requests',
      label: 'Requests (city:file – L London, N New York, T Tokyo, S Sydney)',
      kind: 'text',
      default:
        'T:logo, S:logo, T:logo, N:logo, T:video, S:logo, L:logo, T:logo, N:logo, S:video, T:logo, S:logo',
      placeholder: 'T:logo, S:logo, T:logo',
    },
    {
      id: 'ttl',
      label: 'Time to live (TTL, seconds)',
      kind: 'number',
      default: '60',
      min: 10,
      max: 600,
    },
  ],
  examples: [
    {
      label: 'Short TTL',
      values: { cdn: 'on', requests: 'S:logo, S:logo, S:logo, S:logo, S:logo, S:logo', ttl: '20' },
    },
    { label: 'Origin only', values: { cdn: 'off' } },
  ],
  help: 'The origin server is in London. One request arrives every 10 seconds. Each edge keeps a copy for TTL seconds; after that it must fetch the file again. Switch the edge servers off and compare the average.',
  code: (v) => (v['cdn'] === 'off' ? CODE_OFF : CODE_ON),
  random: (rand, v) => {
    const files = ['logo', 'video', 'font'].slice(0, randomInt(rand, 1, 3));
    return {
      ...v,
      requests: Array.from(
        { length: randomInt(rand, 8, 12) },
        () => `${'LNTTSS'[randomInt(rand, 0, 5)]}:${files[randomInt(rand, 0, files.length - 1)]}`,
      ).join(', '),
      ttl: String([20, 30, 60, 120][randomInt(rand, 0, 3)]),
    };
  },
  run: (v) => {
    const cdn = v['cdn'] !== 'off';
    const reqs = parseRequests(v['requests']);
    const ttl = parseOneInt(v['ttl'], 'the time to live', 10, 600);
    const code = cdn ? CODE_ON : CODE_OFF;
    const served = serveAll(reqs, cdn, ttl);
    const other = serveAll(reqs, !cdn, ttl);
    const top = Math.max(...served.map((s) => s.ms), ...other.map((s) => s.ms));

    const caches = new Map<string, Map<string, number>>(
      CITIES.filter((c) => c.edge).map((c) => [c.id, new Map<string, number>()]),
    );
    let at = -1;
    let now = 0;
    let done = 0;
    let flying: Message[] = [];
    let busy: { city: string; toOrigin: boolean } | null = null;
    let fileMark: { city: string; file: string; state: VisualState } | null = null;
    const count = (k: Kind) => served.slice(0, done).filter((s) => s.kind === k).length;
    const average = (list: readonly Served[]) =>
      list.length ? Math.round(list.reduce((sum, s) => sum + s.ms, 0) / list.length) : 0;
    const tone = (s: Served): VisualState | undefined =>
      s.kind === 'hit'
        ? 'found'
        : s.kind === 'miss'
          ? 'frontier'
          : s.kind === 'expired'
            ? 'removed'
            : undefined;

    const edgePanel = (c: City): CellsPanel => {
      const files = [...caches.get(c.id)!].sort(([a], [b]) => a.localeCompare(b));
      return {
        kind: 'cells',
        label: `${c.name} edge cache`,
        size: 60,
        cells: files.length
          ? files.map(([file, until]) => ({
              id: file,
              value: file,
              caption: `until ${until} s`,
              state:
                fileMark?.city === c.id && fileMark.file === file
                  ? fileMark.state
                  : now >= until
                    ? ('removed' as const)
                    : ('default' as const),
            }))
          : [{ id: 'none', value: '', caption: 'empty', empty: true }],
      };
    };

    const t = new SceneTracer(() => {
      const boxes: Box[] = [
        { id: 'O', x: 0, y: 0, label: 'origin', sub: 'London', width: 80 },
        ...CITIES.map((c): Box => ({
          id: `u${c.id}`,
          ...c.user,
          label: c.id,
          sub: `users in ${c.name}`,
          round: true,
          state: busy?.city === c.id ? 'active' : undefined,
        })),
        ...CITIES.filter((c) => c.edge).map((c): Box => ({
          id: `e${c.id}`,
          ...c.edge!,
          label: 'edge',
          sub: cdn ? `${c.name} · ${caches.get(c.id)!.size} files` : 'not used',
          width: 64,
          state: !cdn ? 'muted' : busy?.city === c.id ? 'active' : undefined,
        })),
      ];
      const links: Link[] = [
        ...CITIES.filter((c) => c.edge).map((c): Link => ({
          from: `e${c.id}`,
          to: 'O',
          label: km(c.km),
          dashed: !cdn,
          state: !cdn ? 'muted' : busy?.city === c.id && busy.toOrigin ? 'active' : undefined,
        })),
        ...CITIES.map((c): Link =>
          cdn && c.edge
            ? {
                from: `u${c.id}`,
                to: `e${c.id}`,
                label: km(EDGE_KM),
                state: busy?.city === c.id ? 'active' : undefined,
              }
            : {
                from: `u${c.id}`,
                to: 'O',
                label: km(c.km),
                state: busy?.city === c.id ? 'active' : undefined,
              },
        ),
      ];
      return {
        chips: [
          { label: 'time', value: `${now} s` },
          { label: 'hits', value: count('hit') },
          { label: 'misses', value: count('miss') + count('expired') },
          { label: 'average', value: `${average(served.slice(0, done))} ms` },
        ],
        panels: [
          clusterPanel('users, edge servers and the origin', boxes, links, flying),
          cellsPanel(
            'requests (one every 10 s; latency below)',
            reqs.map((r) => `${r.city} ${r.file}`),
            Object.fromEntries(
              reqs.map((_, i): [number, VisualState | undefined] => [
                i,
                i === at ? 'active' : i < done ? tone(served[i]) : undefined,
              ]),
            ),
            at >= 0 ? [{ index: at, label: `${now} s`, tone: 'active' }] : [],
            reqs.map((_, i) => (i < done ? `${served[i].ms} ms` : '')),
          ),
          {
            kind: 'bars',
            label: 'latency per request (ms)',
            height: 130,
            max: top,
            bars: served.slice(0, done).map((s, i) => ({
              id: i,
              value: s.ms,
              caption: `${i + 1}`,
              state: i === at ? 'active' : tone(s),
            })),
          },
          ...(cdn ? CITIES.filter((c) => c.edge).map(edgePanel) : []),
        ],
      };
    });

    t.snap(
      `Goal: get a file to users all over the world quickly. The origin server is in London; ${cdn ? 'edge servers in New York, Tokyo and Sydney keep copies close to the users, so most trips stay short.' : 'without a CDN every user, near or far, must go all the way there.'} Each request costs ${BASE_MS} ms of fixed work plus the round trip: light in fibre covers about 200 km per millisecond, so every 100 km of distance adds 1 ms there and back.`,
      -1,
      { requests: reqs.length, ttl: cdn ? `${ttl} s` : 'no edges' },
    );

    reqs.forEach((r, i) => {
      const c = city(r.city);
      const s = served[i];
      at = i;
      now = i * GAP;
      fileMark = null;
      const user = `u${c.id}`;
      const ask = `${now} s: a user in ${c.name} asks for ${r.file}.`;
      if (s.kind === 'direct') {
        busy = { city: c.id, toOrigin: false };
        flying = [{ id: i, from: user, to: 'O', label: r.file, at: 0.6 }];
        done = i + 1;
        t.snap(
          `${ask} ${cdn ? `${c.name} is right next to the origin – no edge is closer – so it is served from there` : `Without a CDN it goes to the origin in London, ${km(c.km)} away`}: ${BASE_MS} + ${roundTrip(c.km)} = ${s.ms} ms.`,
          1,
          {
            city: c.name,
            distance: km(c.km),
            latency: `${BASE_MS} + ${roundTrip(c.km)} = ${s.ms} ms`,
          },
        );
        return;
      }
      const edge = `e${c.id}`;
      const cache = caches.get(c.id)!;
      if (s.kind === 'hit') {
        busy = { city: c.id, toOrigin: false };
        fileMark = { city: c.id, file: r.file, state: 'found' };
        flying = [{ id: i, from: edge, to: user, label: r.file, state: 'found', at: 0.5 }];
        done = i + 1;
        t.snap(
          `${ask} The ${c.name} edge has a copy, still fresh until ${cache.get(r.file)} s: a hit. The file only travels ${km(EDGE_KM)}: ${BASE_MS} + ${roundTrip(EDGE_KM)} = ${s.ms} ms, instead of ${BASE_MS + roundTrip(c.km)} ms from London.`,
          2,
          {
            city: c.name,
            'fresh until': `${cache.get(r.file)} s`,
            latency: `${BASE_MS} + ${roundTrip(EDGE_KM)} = ${s.ms} ms`,
          },
        );
        return;
      }
      busy = { city: c.id, toOrigin: true };
      fileMark = s.kind === 'expired' ? { city: c.id, file: r.file, state: 'removed' } : null;
      flying = [{ id: i, from: edge, to: 'O', label: r.file, state: 'frontier', at: 0.6 }];
      t.snap(
        `${ask} ${s.kind === 'expired' ? `The ${c.name} edge has a copy, but it was fetched at ${s.fetched} s and its TTL of ${ttl} s ran out at ${s.expired} s – it may be out of date.` : `The ${c.name} edge has no copy of ${r.file} yet – a miss.`} So the edge fetches the file from the origin, ${km(c.km)} away.`,
        3,
        { city: c.name, distance: km(c.km), 'round trip': `${roundTrip(c.km)} ms` },
      );
      cache.set(r.file, now + ttl);
      fileMark = { city: c.id, file: r.file, state: 'new' };
      flying = [{ id: i, from: edge, to: user, label: r.file, state: 'frontier', at: 0.5 }];
      done = i + 1;
      t.snap(
        `The edge keeps the copy until ${now} + ${ttl} = ${now + ttl} s and sends it on. This user waited ${BASE_MS} + ${roundTrip(EDGE_KM)} + ${roundTrip(c.km)} = ${s.ms} ms – the next ${c.name} user asking for ${r.file} before ${now + ttl} s gets it in ${BASE_MS + roundTrip(EDGE_KM)} ms.`,
        4,
        {
          'kept until': `${now + ttl} s`,
          latency: `${BASE_MS} + ${roundTrip(EDGE_KM)} + ${roundTrip(c.km)} = ${s.ms} ms`,
        },
      );
    });

    at = -1;
    busy = null;
    flying = [];
    fileMark = null;
    const avg = average(served);
    const otherAvg = average(other);
    const hits = count('hit');
    const misses = count('miss');
    const expired = count('expired');
    const direct = count('direct');
    const farthest = Math.max(...reqs.map((r) => city(r.city).km));
    const farEdge = Math.max(
      0,
      ...reqs.filter((r) => city(r.city).edge).map((r) => city(r.city).km),
    );
    return t.finish(
      cdn
        ? `Average latency with the CDN: ${avg} ms (${plural(hits, 'hit')}, ${plural(misses, 'first-time miss', 'first-time misses')}, ${plural(expired, 'miss', 'misses')} because a copy was too old${direct ? `, ${plural(direct, 'London request')} served by the origin itself` : ''}). With the origin only, the same requests would average ${otherAvg} ms. ${farEdge ? `A hit costs ${BASE_MS + roundTrip(EDGE_KM)} ms anywhere, while the far users pay up to ${BASE_MS + roundTrip(EDGE_KM) + roundTrip(farEdge)} ms on a miss.` : 'Only London asked, and London is served by the origin itself.'} A longer TTL gives more hits, but an edge may then serve an old version for longer.`
        : `Average latency with the origin only: ${avg} ms – the farther the user, the longer the wait (up to ${BASE_MS + roundTrip(farthest)} ms here). With edge servers and a TTL of ${ttl} s, the same requests would average ${otherAvg} ms, because repeated requests are answered nearby.`,
      code.length - 1,
      {
        'average (ms)': avg,
        [cdn ? 'average without CDN (ms)' : 'average with CDN (ms)']: otherAvg,
        ...(cdn ? { hits, misses: misses + expired } : {}),
      },
    );
  },
};
