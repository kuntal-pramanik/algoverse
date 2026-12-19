import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { PlaneRegion, PlaneSegment } from '../../../ui/plane-view/plane-view';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';

type Answer = 'accept' | 'decline' | 'two';

const PERIOD = 4;
const ROUNDS = 3;
const REQUEST_AT = 10;

const CODE: readonly string[] = [
  'every 4 s each driver sends (x, y); index[cell] ← driver',
  'a rider asks: start with the rider’s own cell (ring 0)',
  'search the next ring of cells around it',
  'skip drivers who are busy or whose location is too old',
  'nearest candidate within the searched distance? offer the trip',
  'declined → offer to the next nearest (search more rings if needed)',
  'accepted → match',
];

interface RideDriver {
  readonly name: string;
  x: number;
  y: number;
  updated: number;
  readonly busy: boolean;
  readonly silent: boolean;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;
const busyNote = (names: string[]): string =>
  names.length
    ? `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} on a trip already.`
    : 'Nobody is on a trip yet.';

export const RIDE_HAILING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'ride-hailing',
  legend: [
    { state: 'path', label: 'Rider' },
    { state: 'active', label: 'Rider’s cell / driver offered the trip' },
    { state: 'frontier', label: 'Ring being searched / candidate' },
    { state: 'visited', label: 'Cells already searched' },
    { state: 'found', label: 'Matched driver' },
    { state: 'swap', label: 'Declined' },
    { state: 'removed', label: 'Stale location' },
    { state: 'muted', label: 'Busy (on a trip)' },
  ],
  fields: [
    {
      id: 'answer',
      label: 'Drivers asked',
      kind: 'choice',
      default: 'decline',
      options: [
        { id: 'accept', label: 'Nearest accepts' },
        { id: 'decline', label: 'Nearest declines' },
        { id: 'two', label: 'Two decline' },
      ],
    },
    { id: 'drivers', label: 'Drivers', kind: 'number', default: '10', min: 3, max: 14 },
    { id: 'cells', label: 'Grid cells per side', kind: 'number', default: '5', min: 3, max: 8 },
    { id: 'riderX', label: 'Rider x', kind: 'number', default: '52', min: 0, max: 100 },
    { id: 'riderY', label: 'Rider y', kind: 'number', default: '47', min: 0, max: 100 },
    { id: 'stale', label: 'Stale after (s)', kind: 'number', default: '8', min: 3, max: 20 },
    { id: 'seed', label: 'Seed', kind: 'number', default: '11', min: 1, max: 9999 },
  ],
  examples: [
    { label: 'Fine grid, everyone accepts', values: { answer: 'accept', cells: '8', seed: '4' } },
    {
      label: 'Few drivers, two decline',
      values: { answer: 'two', drivers: '5', seed: '23', riderX: '10', riderY: '90' },
    },
  ],
  help: 'Drivers report every 4 seconds; one phone stops reporting after the first report. The rider asks at 10 s. A location older than the stale limit is not trusted.',
  code: () => CODE,
  random: (rand, v) => ({
    ...v,
    drivers: String(randomInt(rand, 3, 14)),
    cells: String(randomInt(rand, 3, 8)),
    riderX: String(randomInt(rand, 0, 100)),
    riderY: String(randomInt(rand, 0, 100)),
    stale: String(randomInt(rand, 3, 20)),
    seed: String(randomInt(rand, 1, 9999)),
  }),
  run: (v) => {
    const answer: Answer =
      v['answer'] === 'accept' || v['answer'] === 'two' ? v['answer'] : 'decline';
    const n = parseOneInt(v['drivers'], 'the number of drivers', 3, 14);
    const cells = parseOneInt(v['cells'], 'cells per side', 3, 8);
    const rx = parseOneInt(v['riderX'], 'the rider’s x', 0, 100);
    const ry = parseOneInt(v['riderY'], 'the rider’s y', 0, 100);
    const stale = parseOneInt(v['stale'], 'the stale limit', 3, 20);
    const rand = seededRandom(parseOneInt(v['seed'], 'the seed', 1, 9999));
    const cs = 100 / cells;
    const silentIdx = randomInt(rand, 0, n - 1);
    const drivers: RideDriver[] = Array.from({ length: n }, (_, i) => ({
      name: `D${i + 1}`,
      x: randomInt(rand, 3, 97),
      y: randomInt(rand, 3, 97),
      updated: 0,
      busy: i !== silentIdx && rand() < 0.2,
      silent: i === silentIdx,
    }));
    const cellOf = (x: number, y: number) => ({
      c: Math.min(cells - 1, Math.floor(x / cs)),
      r: Math.min(cells - 1, Math.floor(y / cs)),
    });
    const cellName = (x: number, y: number) => {
      const { c, r } = cellOf(x, y);
      return `(${c},${r})`;
    };
    const dist = (d: RideDriver) => Math.hypot(d.x - rx, d.y - ry);
    const home = cellOf(rx, ry);

    let now = 0;
    let requested = false;
    let ring = -1;
    const declined = new Set<number>();
    let offered = -1;
    let matched = -1;
    let candidates = new Set<number>();
    let moved = new Set<number>();
    const tooOld = (d: RideDriver) => now - d.updated > stale;
    const ringOf = (c: number, r: number) => Math.max(Math.abs(c - home.c), Math.abs(r - home.r));
    const lines: PlaneSegment[] = [
      ...Array.from({ length: cells - 1 }, (_, i) => ({
        id: `gx${i}`,
        x1: r1((i + 1) * cs),
        y1: 0,
        x2: r1((i + 1) * cs),
        y2: 100,
        state: 'muted' as const,
        dashed: true,
      })),
      ...Array.from({ length: cells - 1 }, (_, i) => ({
        id: `gy${i}`,
        x1: 0,
        y1: r1((i + 1) * cs),
        x2: 100,
        y2: r1((i + 1) * cs),
        state: 'muted' as const,
        dashed: true,
      })),
    ];
    const status = (i: number): string => {
      const d = drivers[i];
      if (i === matched) return 'matched';
      if (i === offered) return 'offered';
      if (declined.has(i)) return 'declined';
      if (d.busy) return 'busy';
      if (requested && tooOld(d)) return 'stale';
      return 'free';
    };
    const tone = (i: number): VisualState => {
      const s = status(i);
      return s === 'matched'
        ? 'found'
        : s === 'offered'
          ? 'active'
          : s === 'declined'
            ? 'swap'
            : s === 'busy'
              ? 'muted'
              : s === 'stale'
                ? 'removed'
                : candidates.has(i) || moved.has(i)
                  ? 'frontier'
                  : 'default';
    };
    const t = new SceneTracer(() => {
      const regions: PlaneRegion[] = [];
      if (requested)
        for (let c = 0; c < cells; c++)
          for (let r = 0; r < cells; r++) {
            const k = ringOf(c, r);
            if (k > ring) continue;
            regions.push({
              id: `c${c}-${r}`,
              points: [
                [r1(c * cs), r1(r * cs)],
                [r1((c + 1) * cs), r1(r * cs)],
                [r1((c + 1) * cs), r1((r + 1) * cs)],
                [r1(c * cs), r1((r + 1) * cs)],
              ],
              state: k === 0 && ring === 0 ? 'active' : k === ring ? 'frontier' : 'visited',
            });
          }
      const pick = matched >= 0 ? matched : offered;
      return {
        chips: [
          { label: 'time', value: `${now} s` },
          { label: 'ring', value: ring >= 0 ? ring : '–' },
          { label: 'declined', value: declined.size },
        ],
        panels: [
          {
            kind: 'plane',
            label: `city map (${cells} × ${cells} grid)`,
            regions,
            segments: [
              ...lines,
              ...(pick >= 0
                ? [
                    {
                      id: 'trip',
                      x1: rx,
                      y1: ry,
                      x2: drivers[pick].x,
                      y2: drivers[pick].y,
                      state: (matched >= 0 ? 'found' : 'active') as VisualState,
                      dashed: matched < 0,
                    },
                  ]
                : []),
            ],
            points: [
              ...drivers.map((d, i) => ({
                id: `d${i}`,
                x: d.x,
                y: d.y,
                label: d.name,
                state: tone(i),
              })),
              ...(requested
                ? [{ id: 'rider', x: rx, y: ry, label: 'rider', state: 'path' as const }]
                : []),
            ],
          },
          matrixPanel(
            'location index (latest report of every driver)',
            drivers.map((d, i) => [
              `${d.x}, ${d.y}`,
              cellName(d.x, d.y),
              `${d.updated} s`,
              `${now - d.updated} s`,
              requested && (candidates.has(i) || declined.has(i) || i === offered || i === matched)
                ? r1(dist(d))
                : '',
              status(i),
            ]),
            (r) => tone(r),
            {
              rows: drivers.map((d) => d.name),
              cols: ['x, y', 'cell', 'seen', 'age', 'dist', 'status'],
            },
          ),
        ],
      };
    });

    t.snap(
      `Goal: match a rider with the nearest free driver within moments, although thousands of drivers move all the time. Drivers send their position every ${PERIOD} s into an index of grid cells, so a request only has to look at the cells around the rider – ring after ring – instead of at every driver.`,
      -1,
      { drivers: n, grid: `${cells} × ${cells}`, 'cell size': r1(cs) },
    );
    moved = new Set(drivers.map((_, i) => i));
    t.snap(
      `0 s: all ${plural(n, 'driver')} report their position. Each one is filed under its cell, e.g. ${drivers[0].name} at (${drivers[0].x}, ${drivers[0].y}) → cell ${cellName(drivers[0].x, drivers[0].y)} (cell = ⌊x / ${r1(cs)}⌋, ⌊y / ${r1(cs)}⌋). ${busyNote(drivers.filter((d) => d.busy).map((d) => d.name))}`,
      0,
      { time: 0, reports: n },
    );
    for (let round = 1; round < ROUNDS; round++) {
      now = round * PERIOD;
      const changed: string[] = [];
      moved = new Set();
      drivers.forEach((d, i) => {
        if (d.silent) return;
        const before = cellName(d.x, d.y);
        d.x = Math.max(0, Math.min(100, d.x + randomInt(rand, -8, 8)));
        d.y = Math.max(0, Math.min(100, d.y + randomInt(rand, -8, 8)));
        d.updated = now;
        const after = cellName(d.x, d.y);
        if (after !== before) {
          changed.push(`${d.name} ${before} → ${after}`);
          moved.add(i);
        }
      });
      const silent = drivers[silentIdx];
      t.snap(
        `${now} s: ${plural(n - 1, 'driver')} report again – an update only overwrites one entry, so it is cheap. ${changed.length ? `Moved to another cell: ${changed.join(', ')}.` : 'Nobody crossed into another cell.'} ${silent.name} sends nothing: its phone lost the connection, so its entry still says ${silent.updated} s.`,
        0,
        { time: now, 'cell changes': changed.length },
      );
    }
    moved = new Set();
    now = REQUEST_AT;
    requested = true;
    ring = 0;
    const usable = (i: number) => !drivers[i].busy && !tooOld(drivers[i]) && !declined.has(i);
    const inRing = (i: number, k: number) => {
      const { c, r } = cellOf(drivers[i].x, drivers[i].y);
      return ringOf(c, r) === k;
    };
    const look = (k: number): void => {
      const here = drivers.map((_, i) => i).filter((i) => inRing(i, k));
      const good = here.filter(usable);
      good.forEach((i) => candidates.add(i));
      const skipped = here.filter((i) => !usable(i) && !declined.has(i));
      const why = skipped
        .map((i) =>
          drivers[i].busy
            ? `${drivers[i].name} is busy`
            : `${drivers[i].name}’s location is ${now - drivers[i].updated} s old (> ${stale} s), so it cannot be trusted`,
        )
        .join('; ');
      const what =
        k === 0
          ? `the rider’s own cell ${cellName(rx, ry)}`
          : `ring ${k} (the cells ${k} step${k === 1 ? '' : 's'} away)`;
      t.snap(
        `${k === 0 ? `${now} s: the rider at (${rx}, ${ry}) asks for a car. ` : ''}Search ${what}: ${good.length ? `free drivers ${good.map((i) => `${drivers[i].name} (${r1(dist(drivers[i]))} away)`).join(', ')}` : 'no free driver'}.${why ? ` Skipped: ${why}.` : ''}`,
        k === 0 ? 1 : skipped.length ? 3 : 2,
        { ring: k, found: good.length, skipped: skipped.length },
      );
    };
    const coversAll = () =>
      home.c - ring <= 0 &&
      home.c + ring >= cells - 1 &&
      home.r - ring <= 0 &&
      home.r + ring >= cells - 1;
    /** Distance from the rider to the nearest edge of the searched block that is not the map edge. */
    const reachOf = (k: number): number =>
      Math.min(
        home.c - k > 0 ? rx - (home.c - k) * cs : Infinity,
        home.c + k < cells - 1 ? (home.c + k + 1) * cs - rx : Infinity,
        home.r - k > 0 ? ry - (home.r - k) * cs : Infinity,
        home.r + k < cells - 1 ? (home.r + k + 1) * cs - ry : Infinity,
      );
    /** The nearest usable driver, searching more rings until nobody outside can be nearer. */
    const nextBest = (): number => {
      for (;;) {
        const pool = [...candidates]
          .filter(usable)
          .sort((a, b) => dist(drivers[a]) - dist(drivers[b]) || a - b);
        const reach = reachOf(ring);
        if (pool.length && (dist(drivers[pool[0]]) <= reach || coversAll())) return pool[0];
        if (coversAll()) return -1;
        if (pool.length)
          t.snap(
            `${drivers[pool[0]].name} is ${r1(dist(drivers[pool[0]]))} away, but the edge of the searched cells is only ${r1(reach)} from the rider – a driver just beyond it, in the next ring, could be closer. Look one ring further.`,
            4,
            { best: r1(dist(drivers[pool[0]])), reach: r1(reach) },
          );
        ring++;
        look(ring);
      }
    };
    look(0);
    const declines = answer === 'accept' ? 0 : answer === 'decline' ? 1 : 2;
    let offers = 0;
    for (;;) {
      const best = nextBest();
      if (best < 0) break;
      offered = best;
      offers++;
      t.snap(
        `${drivers[best].name} is the nearest free driver (${r1(dist(drivers[best]))} away${coversAll() ? '' : `, no more than the ${r1(reachOf(ring))} to the edge of the searched cells, so nobody outside can be nearer`}). The trip is offered to ${drivers[best].name}, who has a few seconds to answer.`,
        4,
        { offer: drivers[best].name, distance: r1(dist(drivers[best])) },
      );
      if (declined.size < declines) {
        declined.add(best);
        offered = -1;
        t.snap(
          `${drivers[best].name} declines. The rider is not left waiting: the next nearest free driver gets the offer.`,
          5,
          { declined: declined.size },
        );
        continue;
      }
      matched = best;
      offered = -1;
      break;
    }
    candidates = new Set();
    if (matched < 0)
      return t.finish(
        `No free driver is left on the whole map (${plural(declined.size, 'driver')} declined, the others are busy or out of contact). The rider is asked to try again in a moment.`,
        6,
        { matched: '–', rings: ring, offers },
      );
    const d = drivers[matched];
    return t.finish(
      `Matched: ${d.name} accepts and drives ${r1(dist(d))} to the rider. The search looked at ${plural(ring + 1, 'ring')} of cells and made ${plural(offers, 'offer')}.${coversAll() ? '' : ' Drivers outside the searched rings were never even looked at.'}`,
      6,
      { matched: d.name, distance: r1(dist(d)), rings: ring + 1, offers },
    );
  },
};
