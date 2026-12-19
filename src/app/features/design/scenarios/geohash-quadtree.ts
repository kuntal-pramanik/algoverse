import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { PlanePoint, PlaneRegion, PlaneSegment } from '../../../ui/plane-view/plane-view';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

type Mode = 'geohash' | 'quadtree';

/** The standard geohash alphabet: digits and letters without a, i, l and o. */
export const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
/** Bits of every code on the map (two base-32 characters). */
const FULL_BITS = 10;
const MAX_DEPTH = 5;

const CODE: Record<Mode, readonly string[]> = {
  geohash: [
    'bits ← halve the x range, then the y range, again and again (upper half → 1)',
    'every 5 bits → one base-32 character',
    'cell ← the first b bits of the rider’s code',
    'look in the cell and its 8 neighbours: drivers whose code starts with one of those prefixes',
    'nearest ← the closest of these drivers',
    'farther than one cell width? a closer driver may be outside: b ← b − 2, search again',
    'return nearest',
  ],
  quadtree: [
    'for each driver: walk down to the square that holds it',
    'more than k drivers in a square: split it into 4 equal squares',
    'search: visit the squares nearest to the rider first',
    'square at least as far away as the best driver so far: skip it',
    'check the drivers in the square and keep the nearest',
    'return nearest',
  ],
};

/**
 * Interleaves the bits of x and y (x first): each bit halves the range that is still open and says
 * whether the point lies in the upper half.
 */
export function interleave(
  x: number,
  y: number,
  bits: number,
  xRange: readonly [number, number],
  yRange: readonly [number, number],
): string {
  let [xlo, xhi] = xRange;
  let [ylo, yhi] = yRange;
  let out = '';
  for (let i = 0; i < bits; i++) {
    if (i % 2 === 0) {
      const mid = (xlo + xhi) / 2;
      if (x >= mid) {
        out += '1';
        xlo = mid;
      } else {
        out += '0';
        xhi = mid;
      }
    } else {
      const mid = (ylo + yhi) / 2;
      if (y >= mid) {
        out += '1';
        ylo = mid;
      } else {
        out += '0';
        yhi = mid;
      }
    }
  }
  return out;
}

/** Groups of 5 bits as base-32 characters. */
export const toBase32 = (bits: string): string =>
  (bits.match(/.{5}/g) ?? []).map((g) => BASE32[parseInt(g, 2)]).join('');

/** The standard geohash of a place on Earth, `chars` characters long. */
export const geohash = (lon: number, lat: number, chars: number): string =>
  toBase32(interleave(lon, lat, chars * 5, [-180, 180], [-90, 90]));

const mapBits = (x: number, y: number) => interleave(x, y, FULL_BITS, [0, 100], [0, 100]);

interface Cell {
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
  readonly w: number;
  readonly h: number;
}

/** The cell named by the first `b` bits of a code. */
function cellOf(bits: string, b: number): Cell {
  let col = 0;
  let row = 0;
  for (let i = 0; i < b; i++)
    if (i % 2 === 0) col = col * 2 + Number(bits[i]);
    else row = row * 2 + Number(bits[i]);
  const cols = 2 ** Math.ceil(b / 2);
  const rows = 2 ** Math.floor(b / 2);
  return { col, row, cols, rows, w: 100 / cols, h: 100 / rows };
}

/** The bit prefix of the cell in column `col`, row `row` of a grid of `b`-bit cells. */
function prefixOf(col: number, row: number, b: number): string {
  const xb = col.toString(2).padStart(Math.ceil(b / 2), '0');
  const yb = row.toString(2).padStart(Math.floor(b / 2), '0');
  let out = '';
  for (let i = 0; i < b; i++) out += i % 2 === 0 ? xb[i / 2] : yb[(i - 1) / 2];
  return out;
}

const rect = (
  id: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  state: VisualState,
): PlaneRegion => ({
  id,
  points: [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ],
  state,
});

const r1 = (v: number): number => Math.round(v * 10) / 10;
/** Bits in groups of five, so the base-32 characters are easy to see. */
const spaced = (bits: string): string => (bits.match(/.{1,5}/g) ?? []).join(' ');

interface Driver {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly bits: string;
}

interface QNode {
  readonly id: number;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly depth: number;
  points: number[];
  kids: QNode[] | null;
}

/** Drivers typed as x y pairs, or – when the list is empty – 12 drivers made from the seed. */
function readDrivers(text: string | undefined, seedText: string | undefined): Driver[] {
  let xy: number[];
  if ((text ?? '').trim()) {
    xy = parseInts(text, { what: 'driver coordinates', minCount: 4, maxCount: 32, lo: 0, hi: 100 });
    if (xy.length % 2)
      throw new InputError(
        'Give two numbers (x and y) for every driver – an odd number of values was typed.',
      );
  } else {
    const rand = seededRandom(parseOneInt(seedText, 'the seed', 1, 9999));
    xy = Array.from({ length: 24 }, () => randomInt(rand, 2, 98));
  }
  return Array.from({ length: xy.length / 2 }, (_, i) => ({
    name: `D${i + 1}`,
    x: xy[2 * i],
    y: xy[2 * i + 1],
    bits: mapBits(xy[2 * i], xy[2 * i + 1]),
  }));
}

export const GEO_INDEX: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'geohash-quadtree',
  legend: [
    { state: 'path', label: 'Rider' },
    { state: 'active', label: 'Rider’s cell / square being checked' },
    { state: 'frontier', label: 'Neighbouring cells / candidates' },
    { state: 'found', label: 'Nearest driver so far' },
    { state: 'visited', label: 'Square already checked' },
    { state: 'muted', label: 'Skipped – too far away' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Index',
      kind: 'choice',
      default: 'geohash',
      options: [
        { id: 'geohash', label: 'Geohash' },
        { id: 'quadtree', label: 'Quadtree' },
      ],
    },
    {
      id: 'drivers',
      label: 'Drivers (x y pairs, 0–100; empty = from the seed)',
      kind: 'text',
      default: '12 84, 30 62, 46 90, 71 78, 88 55, 62 40, 35 28, 15 45, 80 15, 52 8, 58 63, 93 92',
    },
    {
      id: 'seed',
      label: 'Seed (when the list is empty)',
      kind: 'number',
      default: '7',
      min: 1,
      max: 9999,
    },
    { id: 'riderX', label: 'Rider x', kind: 'number', default: '60', min: 0, max: 100 },
    { id: 'riderY', label: 'Rider y', kind: 'number', default: '52', min: 0, max: 100 },
    { id: 'bits', label: 'Geohash bits b', kind: 'number', default: '6', min: 2, max: 10 },
    {
      id: 'k',
      label: 'Quadtree: drivers per square k',
      kind: 'number',
      default: '2',
      min: 1,
      max: 4,
    },
  ],
  examples: [
    {
      label: 'Tiny cells: search twice',
      values: { mode: 'geohash', bits: '10', riderX: '20', riderY: '20' },
    },
    {
      label: 'Busy city centre',
      values: {
        mode: 'quadtree',
        drivers: '40 40, 42 44, 45 41, 47 47, 44 49, 49 43, 41 46, 10 90, 90 90, 85 10, 12 12',
        riderX: '46',
        riderY: '45',
        k: '1',
      },
    },
  ],
  help: 'The map runs from 0 to 100 in both directions. Geohash cells all have the same size; quadtree squares split only where drivers crowd together.',
  code: (v) => CODE[mode(v['mode'])],
  random: (rand, v) => ({
    ...v,
    drivers: Array.from(
      { length: randomInt(rand, 6, 14) },
      () => `${randomInt(rand, 0, 100)} ${randomInt(rand, 0, 100)}`,
    ).join(', '),
    riderX: String(randomInt(rand, 0, 100)),
    riderY: String(randomInt(rand, 0, 100)),
    bits: String(randomInt(rand, 2, 10)),
    k: String(randomInt(rand, 1, 3)),
  }),
  run: (v) => {
    const m = mode(v['mode']);
    const drivers = readDrivers(v['drivers'], v['seed']);
    const rx = parseOneInt(v['riderX'], 'the rider’s x', 0, 100);
    const ry = parseOneInt(v['riderY'], 'the rider’s y', 0, 100);
    const bits = parseOneInt(v['bits'], 'the number of bits', 2, 10);
    const k = parseOneInt(v['k'], 'drivers per square', 1, 4);
    return m === 'geohash' ? runGeohash(drivers, rx, ry, bits) : runQuadtree(drivers, rx, ry, k);
  },
};

function mode(text: string | undefined): Mode {
  return text === 'quadtree' ? 'quadtree' : 'geohash';
}

const dist = (d: Driver, x: number, y: number): number => Math.hypot(d.x - x, d.y - y);

function runGeohash(drivers: Driver[], rx: number, ry: number, startBits: number) {
  const riderBits = mapBits(rx, ry);
  let regions: PlaneRegion[] = [];
  let lines: PlaneSegment[] = [];
  let b = 0;
  let shown = 0; // rider bits shown so far
  let candidates = new Set<number>();
  let best = -1;
  let checked = 0;
  let searches = 0;
  const gridLines = (bb: number): PlaneSegment[] => {
    const c = cellOf('0'.repeat(bb), bb);
    return [
      ...Array.from({ length: c.cols - 1 }, (_, i) => ({
        id: `gx${i}`,
        x1: (i + 1) * c.w,
        y1: 0,
        x2: (i + 1) * c.w,
        y2: 100,
        state: 'muted' as const,
        dashed: true,
      })),
      ...Array.from({ length: c.rows - 1 }, (_, i) => ({
        id: `gy${i}`,
        x1: 0,
        y1: (i + 1) * c.h,
        x2: 100,
        y2: (i + 1) * c.h,
        state: 'muted' as const,
        dashed: true,
      })),
    ];
  };
  const points = (): PlanePoint[] => [
    ...drivers.map((d, i) => ({
      id: `d${i}`,
      x: d.x,
      y: d.y,
      label: d.name,
      state: (i === best ? 'found' : candidates.has(i) ? 'frontier' : 'default') as VisualState,
    })),
    { id: 'rider', x: rx, y: ry, label: 'rider', state: 'path' },
  ];
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'drivers', value: drivers.length },
      { label: 'prefix bits b', value: b || '–' },
      { label: 'distances measured', value: checked },
    ],
    panels: [
      {
        kind: 'plane',
        label: 'map (rider and drivers)',
        points: points(),
        regions,
        segments: [
          ...lines,
          ...(best >= 0
            ? [
                {
                  id: 'best',
                  x1: rx,
                  y1: ry,
                  x2: drivers[best].x,
                  y2: drivers[best].y,
                  state: 'found' as const,
                },
              ]
            : []),
        ],
      },
      cellsPanel(
        'rider’s code (x and y bits take turns)',
        riderBits.split('').map((c, i) => (i < shown ? c : '·')),
        Object.fromEntries(
          riderBits
            .split('')
            .map((_, i): [number, VisualState | undefined] => [
              i,
              i >= shown ? 'muted' : b && i < b ? 'active' : undefined,
            ]),
        ),
        b ? [{ index: b - 1, label: `prefix ends (b = ${b})`, tone: 'active' }] : [],
        riderBits.split('').map((_, i) => (i % 2 === 0 ? 'x' : 'y')),
      ),
      matrixPanel(
        'drivers and their codes',
        drivers.map((d, i) => [
          d.name,
          `${d.x}, ${d.y}`,
          spaced(d.bits),
          toBase32(d.bits),
          candidates.has(i) || i === best ? r1(dist(d, rx, ry)) : '',
        ]),
        (r) => (r === best ? 'found' : candidates.has(r) ? 'frontier' : undefined),
        { cols: ['driver', 'x, y', 'bits', 'hash', 'dist'] },
      ),
    ],
  }));

  t.snap(
    `Goal: find the driver nearest to the rider at (${rx}, ${ry}) without measuring the distance to all ${plural(drivers.length, 'driver')}. A geohash turns a position into a short code: every bit halves the map, so places close together usually share the start of their code, and a database finds them with a quick prefix search.`,
    -1,
    { drivers: drivers.length, rider: `${rx}, ${ry}` },
  );
  // the rider's code, two bits (one x, one y) per frame
  let x0 = 0;
  let x1 = 100;
  let y0 = 0;
  let y1 = 100;
  for (let i = 0; i < FULL_BITS; i += 2) {
    const xm = (x0 + x1) / 2;
    const ym = (y0 + y1) / 2;
    const xb = riderBits[i];
    const yb = riderBits[i + 1];
    const xs = `x: ${rx} ${xb === '1' ? '≥' : '<'} ${xm} → ${xb}`;
    const ys = `y: ${ry} ${yb === '1' ? '≥' : '<'} ${ym} → ${yb}`;
    if (xb === '1') x0 = xm;
    else x1 = xm;
    if (yb === '1') y0 = ym;
    else y1 = ym;
    shown = i + 2;
    regions = [rect('box', x0, y0, x1, y1, 'active')];
    t.snap(
      `Bits ${i + 1} and ${i + 2}: is the rider in the upper half of the range still open? ${xs}, ${ys}. The rider is now known to be inside x ${x0}–${x1}, y ${y0}–${y1}.`,
      0,
      { bit: i + 2, x: `${x0}–${x1}`, y: `${y0}–${y1}`, code: spaced(riderBits.slice(0, i + 2)) },
    );
  }
  const chars = toBase32(riderBits);
  t.snap(
    `Every 5 bits make one base-32 character: ${riderBits.slice(0, 5)} = ${parseInt(riderBits.slice(0, 5), 2)} → "${chars[0]}", ${riderBits.slice(5)} = ${parseInt(riderBits.slice(5), 2)} → "${chars[1]}". The rider’s geohash is "${chars}". The table shows the codes of all drivers, worked out the same way when they reported their position.`,
    1,
    { code: spaced(riderBits), geohash: chars },
  );

  b = startBits;
  for (;;) {
    searches++;
    const c = cellOf(riderBits, b);
    const prefixes = new Map<string, boolean>();
    regions = [];
    for (let dc = -1; dc <= 1; dc++)
      for (let dr = -1; dr <= 1; dr++) {
        const col = c.col + dc;
        const row = c.row + dr;
        if (col < 0 || row < 0 || col >= c.cols || row >= c.rows) continue;
        prefixes.set(prefixOf(col, row, b), dc === 0 && dr === 0);
        regions.push(
          rect(
            `c${col}-${row}`,
            col * c.w,
            row * c.h,
            (col + 1) * c.w,
            (row + 1) * c.h,
            dc === 0 && dr === 0 ? 'active' : 'frontier',
          ),
        );
      }
    lines = gridLines(b);
    candidates = new Set();
    best = -1;
    const own = riderBits.slice(0, b);
    t.snap(
      `With b = ${b} bits the map is ${c.cols} × ${c.rows} cells of ${r1(c.w)} × ${r1(c.h)}. The rider’s cell is the prefix ${spaced(own)}. A driver just across the border has a different prefix, so the ${plural(prefixes.size - 1, 'neighbouring cell')} ${prefixes.size - 1 === 1 ? 'is' : 'are'} searched too.`,
      2,
      {
        b,
        cells: `${c.cols} × ${c.rows}`,
        'cell size': `${r1(c.w)} × ${r1(c.h)}`,
        prefix: spaced(own),
      },
    );
    drivers.forEach((d, i) => {
      if (prefixes.has(d.bits.slice(0, b))) candidates.add(i);
    });
    checked += candidates.size;
    t.snap(
      candidates.size
        ? `Prefix search: ${plural(candidates.size, 'driver')} (${[...candidates].map((i) => drivers[i].name).join(', ')}) ${candidates.size === 1 ? 'has' : 'have'} a code starting with one of the ${prefixes.size} prefixes. Only ${candidates.size === 1 ? 'this distance needs' : 'these distances need'} measuring; the other ${drivers.length - candidates.size} ${drivers.length - candidates.size === 1 ? 'driver is' : 'drivers are'} ignored.`
        : `Prefix search: no driver has a code starting with any of the ${prefixes.size} prefixes – the cells are empty.`,
      3,
      { candidates: candidates.size, ignored: drivers.length - candidates.size },
    );
    const coversAll = c.cols <= 2 && c.rows <= 2;
    if (candidates.size) {
      best = [...candidates].reduce((a, i) =>
        dist(drivers[i], rx, ry) < dist(drivers[a], rx, ry) ? i : a,
      );
      const d = dist(drivers[best], rx, ry);
      const safe = Math.min(c.w, c.h);
      t.snap(
        `Distances: ${[...candidates].map((i) => `${drivers[i].name} ${r1(dist(drivers[i], rx, ry))}`).join(', ')}. The nearest is ${drivers[best].name} at ${r1(d)}.`,
        4,
        { nearest: drivers[best].name, distance: r1(d) },
      );
      if (coversAll || d <= safe) {
        t.snap(
          coversAll
            ? `These cells cover the whole map, so ${drivers[best].name} is certainly the nearest driver.`
            : `${r1(d)} ≤ ${r1(safe)} (one cell width): every place that close to the rider lies inside the 9 cells, so nobody outside can be nearer. ${drivers[best].name} is the answer.`,
          5,
          { distance: r1(d), 'cell width': r1(safe) },
        );
        break;
      }
      t.snap(
        `${r1(d)} > ${r1(safe)} (one cell width): a driver just outside the searched cells could still be closer. Use 2 bits fewer – every cell becomes twice as wide and twice as tall – and search again.`,
        5,
        { distance: r1(d), 'cell width': r1(safe), 'next b': Math.max(1, b - 2) },
      );
    } else {
      t.snap(
        `Nobody nearby. Use 2 bits fewer – every cell becomes twice as wide and twice as tall – and search again.`,
        5,
        { 'next b': Math.max(1, b - 2) },
      );
    }
    b = Math.max(1, b - 2);
  }
  const d = dist(drivers[best], rx, ry);
  return t.finish(
    `Nearest driver: ${drivers[best].name} at (${drivers[best].x}, ${drivers[best].y}), ${r1(d)} away. It took ${plural(searches, 'prefix search', 'prefix searches')} and ${plural(checked, 'distance')} instead of ${drivers.length}. In a city with 10,000 drivers the saving is much bigger: the prefix search reads only the few drivers in 9 cells.`,
    6,
    { nearest: drivers[best].name, distance: r1(d), measured: checked, searches },
  );
}

function runQuadtree(drivers: Driver[], rx: number, ry: number, k: number) {
  let nextId = 0;
  const make = (x0: number, y0: number, x1: number, y1: number, depth: number): QNode => ({
    id: nextId++,
    x0,
    y0,
    x1,
    y1,
    depth,
    points: [],
    kids: null,
  });
  const root = make(0, 0, 100, 100, 0);
  const marks = new Map<number, VisualState>();
  const placed = new Set<number>();
  let focus = -1;
  let best = -1;
  let checked = 0;
  let squaresChecked = 0;
  let skipped = 0;
  const leaves = (n: QNode): QNode[] => (n.kids ? n.kids.flatMap(leaves) : [n]);
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'squares', value: leaves(root).length },
      { label: 'distances measured', value: checked },
      { label: 'squares skipped', value: skipped },
    ],
    panels: [
      {
        kind: 'plane',
        label: 'map (rider and drivers)',
        regions: leaves(root).map((n) =>
          rect(`q${n.id}`, n.x0, n.y0, n.x1, n.y1, marks.get(n.id) ?? 'default'),
        ),
        points: [
          ...drivers
            .map((d, i) => ({
              id: `d${i}`,
              x: d.x,
              y: d.y,
              label: d.name,
              state: (i === best ? 'found' : i === focus ? 'active' : 'default') as VisualState,
            }))
            .filter((_, i) => placed.has(i)),
          { id: 'rider', x: rx, y: ry, label: 'rider', state: 'path' },
        ],
        segments:
          best >= 0
            ? [
                {
                  id: 'best',
                  x1: rx,
                  y1: ry,
                  x2: drivers[best].x,
                  y2: drivers[best].y,
                  state: 'found',
                },
              ]
            : [],
      },
      matrixPanel(
        'squares (leaves of the quadtree)',
        leaves(root).map((n) => [
          `${r1(n.x0)}–${r1(n.x1)} × ${r1(n.y0)}–${r1(n.y1)}`,
          n.depth,
          n.points.map((p) => drivers[p].name).join(' ') || '–',
        ]),
        (r) => marks.get(leaves(root)[r].id),
        { cols: ['square', 'depth', 'drivers'] },
      ),
    ],
  }));
  const box = (n: QNode) => `${r1(n.x0)}–${r1(n.x1)} × ${r1(n.y0)}–${r1(n.y1)}`;
  const childFor = (n: QNode, d: Driver): QNode => {
    const xm = (n.x0 + n.x1) / 2;
    const ym = (n.y0 + n.y1) / 2;
    return n.kids![(d.y >= ym ? 2 : 0) + (d.x >= xm ? 1 : 0)];
  };
  const split = (n: QNode): void => {
    const xm = (n.x0 + n.x1) / 2;
    const ym = (n.y0 + n.y1) / 2;
    // order: south-west, south-east, north-west, north-east
    n.kids = [
      make(n.x0, n.y0, xm, ym, n.depth + 1),
      make(xm, n.y0, n.x1, ym, n.depth + 1),
      make(n.x0, ym, xm, n.y1, n.depth + 1),
      make(xm, ym, n.x1, n.y1, n.depth + 1),
    ];
    const moving = n.points;
    n.points = [];
    marks.clear();
    n.kids.forEach((kid) => marks.set(kid.id, 'new'));
    for (const p of moving) childFor(n, drivers[p]).points.push(p);
    t.snap(
      `The square ${box(n)} now holds ${moving.length} drivers, more than k = ${k}: split it into 4 squares of ${r1(xm - n.x0)} × ${r1(ym - n.y0)} and move each driver into the quarter it lies in.`,
      1,
      { split: box(n), depth: n.depth + 1 },
    );
    for (const kid of n.kids) if (kid.points.length > k && kid.depth < MAX_DEPTH) split(kid);
  };
  const insert = (i: number): void => {
    let n = root;
    while (n.kids) n = childFor(n, drivers[i]);
    n.points.push(i);
    placed.add(i);
    focus = i;
    marks.clear();
    marks.set(n.id, 'active');
    const d = drivers[i];
    t.snap(
      `${d.name} at (${d.x}, ${d.y}) walks down the tree to the square ${box(n)}, which now holds ${plural(n.points.length, 'driver')}.${n.points.length > k && n.depth >= MAX_DEPTH ? ` That is more than k = ${k}, but the square is already at the deepest level (${MAX_DEPTH}), so it is not split again.` : ''}`,
      0,
      { driver: d.name, square: box(n), depth: n.depth, 'in square': n.points.length },
    );
    if (n.points.length > k && n.depth < MAX_DEPTH) split(n);
  };

  t.snap(
    `Goal: find the driver nearest to the rider at (${rx}, ${ry}) without measuring the distance to all ${plural(drivers.length, 'driver')}. A quadtree splits a square into four only when it holds more than k = ${k} drivers: busy areas get small squares, empty ones stay big. The search then visits the squares nearest to the rider first and skips any square that is farther away than the best driver found so far.`,
    -1,
    { drivers: drivers.length, k },
  );
  drivers.forEach((_, i) => insert(i));
  focus = -1;
  marks.clear();
  t.snap(
    `The index is built: ${plural(leaves(root).length, 'square')}, the deepest at level ${Math.max(...leaves(root).map((n) => n.depth))}. Now the rider at (${rx}, ${ry}) asks for a car.`,
    2,
    { squares: leaves(root).length },
  );

  const gap = (n: QNode): number => {
    const dx = Math.max(n.x0 - rx, 0, rx - n.x1);
    const dy = Math.max(n.y0 - ry, 0, ry - n.y1);
    return Math.hypot(dx, dy);
  };
  const bestDist = () => (best >= 0 ? dist(drivers[best], rx, ry) : Infinity);
  const visit = (n: QNode): void => {
    const g = gap(n);
    if (best >= 0 && g >= bestDist()) {
      const gone = leaves(n);
      gone.forEach((l) => marks.set(l.id, 'muted'));
      skipped += gone.length;
      t.snap(
        `Skip ${box(n)}: its nearest edge is ${r1(g)} from the rider, and ${drivers[best].name} is only ${r1(bestDist())} away, so nobody in ${gone.length === 1 ? 'this square' : `these ${gone.length} squares`} can be closer.`,
        3,
        { gap: r1(g), best: r1(bestDist()), skipped },
      );
      return;
    }
    if (n.kids) {
      [...n.kids]
        .map((kid) => ({ kid, g: gap(kid) }))
        .sort((a, b) => a.g - b.g)
        .forEach(({ kid }) => visit(kid));
      return;
    }
    squaresChecked++;
    marks.set(n.id, 'active');
    const before = best;
    for (const p of n.points) {
      checked++;
      if (dist(drivers[p], rx, ry) < bestDist()) best = p;
    }
    t.snap(
      n.points.length
        ? `Check ${box(n)} (${r1(g)} from the rider): ${n.points.map((p) => `${drivers[p].name} ${r1(dist(drivers[p], rx, ry))}`).join(', ')}. ${best !== before ? `${drivers[best].name} is the nearest so far.` : `Nobody beats ${drivers[best].name} at ${r1(bestDist())}.`}`
        : `Check ${box(n)} (${r1(g)} from the rider): the square is empty.`,
      4,
      {
        square: box(n),
        nearest: best >= 0 ? drivers[best].name : '–',
        distance: best >= 0 ? r1(bestDist()) : '–',
      },
    );
    marks.set(n.id, 'visited');
  };
  visit(root);
  const d = bestDist();
  return t.finish(
    `Nearest driver: ${drivers[best].name} at (${drivers[best].x}, ${drivers[best].y}), ${r1(d)} away. The search checked ${plural(squaresChecked, 'square')}, skipped ${skipped} and measured ${plural(checked, 'distance')} instead of ${drivers.length}.`,
    5,
    { nearest: drivers[best].name, distance: r1(d), measured: checked, skipped },
  );
}
