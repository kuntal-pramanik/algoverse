import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';

export type DiskPolicy = 'fcfs' | 'sstf' | 'scan' | 'cscan' | 'look' | 'clook';
export const DISK_POLICIES: readonly { readonly id: DiskPolicy; readonly label: string }[] = [
  { id: 'fcfs', label: 'FCFS (in order)' },
  { id: 'sstf', label: 'SSTF (nearest first)' },
  { id: 'scan', label: 'SCAN (elevator)' },
  { id: 'cscan', label: 'C-SCAN (one way)' },
  { id: 'look', label: 'LOOK' },
  { id: 'clook', label: 'C-LOOK' },
];

export interface Move {
  readonly from: number;
  readonly to: number;
  /** Request served at the end of the move; -1 for a trip to the edge or back. */
  readonly request: number;
  readonly why: string;
}

/** The way of the head until all requests are served. Trips without a request count as well. */
export function planMoves(
  requests: readonly number[],
  head: number,
  size: number,
  up: boolean,
  policy: DiskPolicy,
): Move[] {
  const moves: Move[] = [];
  let at = head;
  const go = (to: number, request: number, why: string) => {
    moves.push({ from: at, to, request, why });
    at = to;
  };
  const all = requests.map((_, i) => i);
  if (policy === 'fcfs') {
    for (const i of all) go(requests[i], i, 'it is the next one in the order of arrival');
    return moves;
  }
  if (policy === 'sstf') {
    let left = all;
    while (left.length) {
      const way = (i: number) => Math.abs(requests[i] - at);
      const i = left.reduce((a, b) => (way(b) < way(a) ? b : a));
      left = left.filter((x) => x !== i);
      go(requests[i], i, `it is the nearest one, ${way(i)} away`);
    }
    return moves;
  }
  const rising = [...all].sort((a, b) => requests[a] - requests[b] || a - b);
  const falling = [...rising].reverse();
  const ahead = (up ? rising : falling).filter((i) =>
    up ? requests[i] >= head : requests[i] <= head,
  );
  const behind = all.filter((i) => !ahead.includes(i));
  const way = up ? 'upwards' : 'downwards';
  for (const i of ahead) go(requests[i], i, `it is the next one on the way ${way}`);
  if (!behind.length) return moves;
  const [end, start] = up ? [size - 1, 0] : [0, size - 1];
  const circular = policy === 'cscan' || policy === 'clook';
  const rest = (up === circular ? rising : falling).filter((i) => behind.includes(i));
  if ((policy === 'scan' || policy === 'cscan') && at !== end)
    go(end, -1, 'the head always goes on to the edge before it turns');
  if (policy === 'cscan') go(start, -1, 'it returns to the other edge without serving anybody');
  rest.forEach((i, k) =>
    go(
      requests[i],
      i,
      !circular
        ? `it is the next one on the way ${up ? 'downwards' : 'upwards'}`
        : policy === 'clook' && k === 0
          ? 'the head jumps back to the farthest waiting request'
          : `it is the next one on the way ${way}`,
    ),
  );
  return moves;
}

export const distance = (moves: readonly Move[]): number =>
  moves.reduce((s, m) => s + Math.abs(m.to - m.from), 0);

const CODE: Record<DiskPolicy, readonly string[]> = {
  fcfs: [
    'for each request r in order of arrival',
    '  move the head to r; distance ← distance + |r − head|',
    'return distance',
  ],
  sstf: [
    'while requests are waiting',
    '  r ← request closest to the head; move there',
    'return distance',
  ],
  scan: [
    'direction ← as given',
    '  serve every request on the way',
    '  go on to the edge of the disk, then turn round',
    'return distance',
  ],
  cscan: [
    'direction ← as given',
    '  serve every request on the way',
    '  go on to the edge, return to the other edge, continue in the same direction',
    'return distance',
  ],
  look: [
    'direction ← as given',
    '  serve every request on the way',
    '  after the last request in this direction: turn round',
    'return distance',
  ],
  clook: [
    'direction ← as given',
    '  serve every request on the way',
    '  after the last one: jump to the farthest request on the other side',
    'return distance',
  ],
};

export const DISK_SCHEDULING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'disk-scheduling',
  legend: [
    { state: 'active', label: 'Current move' },
    { state: 'visited', label: 'Earlier move' },
    { state: 'frontier', label: 'Move without a request' },
    { state: 'found', label: 'Served' },
  ],
  help: 'Each bar is one move of the head over the tracks, from top to bottom in time. The way back of C-SCAN and C-LOOK is counted too; some books leave it out.',
  fields: [
    {
      id: 'policy',
      label: 'Strategy',
      kind: 'select',
      default: 'sstf',
      options: DISK_POLICIES,
    },
    {
      id: 'way',
      label: 'First direction',
      kind: 'choice',
      default: 'up',
      options: [
        { id: 'up', label: 'Up' },
        { id: 'down', label: 'Down' },
      ],
    },
    {
      id: 'requests',
      label: 'Requested tracks',
      kind: 'text',
      default: '98, 183, 37, 122, 14, 124, 65, 67',
    },
    { id: 'head', label: 'Head starts at', kind: 'number', default: '53', min: 0, max: 999 },
    { id: 'size', label: 'Number of tracks', kind: 'number', default: '200', min: 10, max: 1000 },
  ],
  examples: [
    { label: 'Elevator', values: { policy: 'scan' } },
    {
      label: 'Nearest first is not always best',
      values: { policy: 'sstf', requests: '45, 56, 30, 70, 10, 90', head: '50', size: '100' },
    },
  ],
  code: (v) => CODE[v['policy'] as DiskPolicy],
  random: (rand, v) => {
    const size = Math.min(1000, Math.max(10, Number(v['size']) || 200));
    return {
      requests: Array.from({ length: 8 }, () => randomInt(rand, 0, size - 1)).join(', '),
      head: String(randomInt(rand, 0, size - 1)),
    };
  },
  run: (v) => {
    const policy = v['policy'] as DiskPolicy;
    const up = v['way'] !== 'down';
    const size = parseOneInt(v['size'], 'the number of tracks', 10, 1000);
    const requests = parseInts(v['requests'], {
      what: 'tracks',
      maxCount: 12,
      lo: 0,
      hi: size - 1,
    });
    const head = parseOneInt(v['head'], 'the head position', 0, 999);
    if (head >= size) throw new InputError(`The head must be on a track from 0 to ${size - 1}.`);
    const moves = planMoves(requests, head, size, up, policy);
    const totals = DISK_POLICIES.map((p) => distance(planMoves(requests, head, size, up, p.id)));
    let done = 0;
    let over = false;
    const at = () => (done ? moves[done - 1].to : head);
    const sum = () => distance(moves.slice(0, done));
    const served = () => new Set(moves.slice(0, done).map((m) => m.request));
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'head', value: at() },
        { label: 'distance', value: sum() },
        {
          label: 'served',
          value: `${[...served()].filter((i) => i >= 0).length} of ${requests.length}`,
        },
      ],
      panels: [
        {
          kind: 'cells',
          label: 'requests in order of arrival',
          cells: requests.map((r, i) => ({
            id: i,
            value: r,
            state: served().has(i) ? 'found' : 'default',
            caption: `${i + 1}`,
          })),
        },
        {
          kind: 'spans',
          label: 'way of the head',
          min: 0,
          max: size - 1,
          now: at(),
          spans: done
            ? moves.slice(0, done).map((m, i) => ({
                id: `${i}`,
                label: `${m.from} → ${m.to}`,
                from: Math.min(m.from, m.to),
                to: Math.max(m.from, m.to),
                state: i === done - 1 && !over ? 'active' : m.request < 0 ? 'frontier' : 'visited',
              }))
            : [{ id: 'start', label: `start ${head}`, from: head, to: head, state: 'active' }],
        },
        ...(over
          ? [
              {
                kind: 'bars' as const,
                label: 'distance with each strategy',
                height: 150,
                max: Math.max(...totals),
                bars: DISK_POLICIES.map((p, i) => ({
                  id: i,
                  value: totals[i],
                  caption: p.label.split(' ')[0],
                  state: p.id === policy ? ('active' as const) : ('default' as const),
                })),
              },
            ]
          : []),
      ],
    }));
    t.snap(
      `Goal: serve ${plural(requests.length, 'request')} while the disk head moves as little as possible, because moving it is the slowest part of reading a disk. The head starts at track ${head}. ${
        {
          fcfs: 'FCFS simply follows the order of arrival.',
          sstf: 'SSTF always goes to the nearest request.',
          scan: 'SCAN moves like an elevator from edge to edge.',
          cscan:
            'C-SCAN serves requests in one direction only, so that everybody waits about equally long.',
          look: 'LOOK is an elevator that turns round as soon as nobody waits further on.',
          clook:
            'C-LOOK serves requests in one direction only and jumps back to the farthest request.',
        }[policy]
      }`,
      -1,
      { head },
    );
    for (const m of moves) {
      done++;
      const d = Math.abs(m.to - m.from);
      t.snap(
        `${m.request >= 0 ? `Serve track ${m.to}` : `Move to track ${m.to}`}: ${m.why}. Distance |${m.to} − ${m.from}| = ${d}, in total ${sum()}.`,
        m.request >= 0 ? 1 : 2,
        { head: m.to, move: d, total: sum() },
      );
    }
    over = true;
    const least = Math.min(...totals);
    const best = DISK_POLICIES.filter((_, i) => totals[i] === least).map(
      (p) => p.label.split(' ')[0],
    );
    return t.finish(
      `All requests served with a distance of ${sum()} tracks. The shortest of the six here: ${best.join(' and ')} with ${least}. ${
        policy === 'sstf'
          ? 'Nearest first is fast, but far-away requests can starve when new ones keep coming nearby.'
          : policy === 'fcfs'
            ? 'In order of arrival is fair, but the head runs back and forth.'
            : 'A sweep serves everybody sooner or later, so nobody starves.'
      }`,
      CODE[policy].length - 1,
      { total: sum(), order: moves.map((m) => m.to).join(' ') },
    );
  },
};
