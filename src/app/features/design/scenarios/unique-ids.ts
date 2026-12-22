import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  MatrixPanel,
  ScenePanel,
  SceneTracer,
  matrixPanel,
  plural,
} from '../../../ui/scene-view/scene';
import { Box, Link, Message, clusterPanel, inRow } from './cluster';

type Method = 'snowflake' | 'uuid' | 'counter';
type Counter = 'central' | 'local' | 'ranges';

/** Bits for the machine number in a Snowflake id. */
const MACHINE_BITS = 10;
/** Millisecond (since the service's own epoch) at which every machine starts. */
const START_MS = 1000;
/** Numbers handed out per request when the counter gives out ranges. */
const BLOCK = 4;

const CODE: Record<'snowflake' | 'uuid' | Counter, readonly string[]> = {
  snowflake: [
    'time ← the current millisecond (since our own epoch)',
    'same millisecond as my last id: sequence ← sequence + 1',
    'sequence used up (2^s ids this ms): wait for the next millisecond; sequence ← 0',
    'id ← time · 2^(10 + s) + machine · 2^s + sequence',
  ],
  uuid: [
    'take 122 random bits',
    'add the version (4) and variant bits: 128 bits in all',
    'write them as 32 hex digits: 8-4-4-4-12',
  ],
  central: [
    'ask the one shared counter for the next number (a network round trip)',
    'the counter adds 1 under a lock and answers – one caller at a time',
  ],
  local: [
    'each machine adds 1 to its own counter',
    'nobody coordinates, so two machines hand out the same numbers',
  ],
  ranges: [
    `block used up: ask the shared counter for the next block of ${BLOCK} numbers`,
    'hand out the numbers of the block locally, without any network',
  ],
};

export const UNIQUE_IDS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'unique-ids',
  legend: [
    { state: 'new', label: 'Id just made' },
    { state: 'swap', label: 'Waited for the next millisecond' },
    { state: 'removed', label: 'Clash: id already used' },
    { state: 'active', label: 'Request to the counter' },
    { state: 'visited', label: 'Bits of the id' },
  ],
  fields: [
    {
      id: 'method',
      label: 'Method',
      kind: 'choice',
      default: 'snowflake',
      options: [
        { id: 'snowflake', label: 'Snowflake' },
        { id: 'uuid', label: 'UUID v4' },
        { id: 'counter', label: 'Auto-increment' },
      ],
    },
    {
      id: 'counter',
      label: 'Auto-increment with',
      kind: 'select',
      default: 'central',
      options: [
        { id: 'central', label: 'One shared counter' },
        { id: 'local', label: 'A counter per machine' },
        { id: 'ranges', label: 'Ranges from a shared counter' },
      ],
    },
    { id: 'machines', label: 'Machines', kind: 'number', default: '3', min: 1, max: 4 },
    {
      id: 'ids',
      label: 'Ids per machine (same millisecond)',
      kind: 'number',
      default: '5',
      min: 1,
      max: 8,
    },
    {
      id: 'seqBits',
      label: 'Sequence bits s (Snowflake)',
      kind: 'number',
      default: '2',
      min: 1,
      max: 12,
    },
    { id: 'seed', label: 'Random seed (UUID)', kind: 'number', default: '42', min: 1, max: 99999 },
  ],
  examples: [
    {
      label: 'Two counters clash',
      values: { method: 'counter', counter: 'local', machines: '2', ids: '4' },
    },
    { label: 'Real Snowflake: 12 sequence bits', values: { method: 'snowflake', seqBits: '12' } },
    { label: 'UUIDs need no coordination', values: { method: 'uuid', machines: '4', ids: '3' } },
  ],
  help: 'Every machine needs its ids in the same millisecond. Real Snowflake uses 41 bits of time, 10 of machine and 12 of sequence (4096 ids per millisecond per machine); fewer sequence bits show what happens when they run out.',
  code: (v) => {
    const m = method(v['method']);
    return m === 'counter' ? CODE[counter(v['counter'])] : CODE[m];
  },
  random: (rand, v) => ({
    ...v,
    machines: String(randomInt(rand, 1, 4)),
    ids: String(randomInt(rand, 1, 8)),
    seqBits: String(randomInt(rand, 1, 4)),
    seed: String(randomInt(rand, 1, 99999)),
  }),
  run: (v) => {
    const m = method(v['method']);
    const flavour = counter(v['counter']);
    const n = parseOneInt(v['machines'], 'the number of machines', 1, 4);
    const k = parseOneInt(v['ids'], 'the ids per machine', 1, 8);
    const s = m === 'snowflake' ? parseOneInt(v['seqBits'], 'the sequence bits', 1, 12) : 12;
    const seed = m === 'uuid' ? parseOneInt(v['seed'], 'the seed', 1, 99999) : 1;
    const rand = seededRandom(seed);
    const total = n * k;

    const names = Array.from({ length: n }, (_, i) => `M${i + 1}`);
    /** Ids made so far per machine (shown text) and their raw value for the clash check. */
    const made: { text: string; key: string; state?: VisualState }[][] = names.map(() => []);
    const clock = names.map(() => START_MS);
    const seq = names.map(() => -1);
    const block = names.map(() => ({ next: 0, end: -1 }));
    let shared = 0;
    let counterBusyUntil = START_MS;
    let waits = 0;
    let calls = 0;
    let clashes = 0;
    let focus = -1;
    let flying: Message[] = [];
    let newest: { parts: (string | number)[][]; rows: string[]; label: string } | null = null;
    const seen = new Set<string>();

    const spots = inRow(n, 0, m === 'counter' ? 150 : 40, 150);
    const sub = (i: number): string => {
      if (m === 'snowflake')
        return seq[i] < 0 ? `ms ${clock[i]}` : `ms ${clock[i]} · seq ${seq[i]}`;
      if (m === 'uuid') return `${made[i].length} made`;
      if (flavour === 'ranges')
        return block[i].end < 0 ? 'no block' : `block ${block[i].end - BLOCK + 1}–${block[i].end}`;
      return `${made[i].length} made`;
    };
    const t = new SceneTracer(() => {
      const boxes: Box[] = [
        ...(m === 'counter' && flavour !== 'local'
          ? [{ id: 'DB', x: 0, y: 0, label: 'counter', sub: `next ${shared + 1}`, width: 96 }]
          : []),
        ...names.map((nm, i) => ({
          id: nm,
          ...spots[i],
          label: nm,
          width: 112,
          badge: m === 'snowflake' ? `machine ${i + 1}` : undefined,
          sub: sub(i),
          state: (i === focus ? 'new' : undefined) as VisualState | undefined,
        })),
      ];
      const links: Link[] =
        m === 'counter' && flavour !== 'local'
          ? names.map((nm) => ({ from: nm, to: 'DB', directed: true }))
          : [];
      const width = Math.max(1, ...made.map((r) => r.length));
      const panels: ScenePanel[] = [
        clusterPanel(
          m === 'counter' && flavour !== 'local'
            ? 'machines and the shared counter'
            : 'machines (no coordination)',
          boxes,
          links,
          flying,
        ),
        {
          kind: 'matrix',
          label: m === 'uuid' ? 'ids made (first 8 hex digits)' : 'ids made',
          rowHeaders: names,
          cellSize: m === 'snowflake' ? 92 : m === 'uuid' ? 104 : 48,
          rows: made.map((r) =>
            Array.from({ length: width }, (_, c) =>
              r[c]
                ? { value: r[c].text, state: r[c].state ?? 'visited' }
                : { value: '', state: 'muted' as VisualState },
            ),
          ),
        } satisfies MatrixPanel,
      ];
      if (newest)
        panels.push(
          matrixPanel(
            newest.label,
            newest.parts,
            (r, c) => (newest?.parts[r][c] === '' ? 'muted' : 'visited'),
            {
              rows: newest.rows,
              cellSize: m === 'snowflake' ? 22 : 112,
            },
          ),
        );
      return {
        chips: [
          { label: 'ids', value: `${made.flat().length} of ${total}` },
          ...(m === 'snowflake' ? [{ label: 'waits', value: waits }] : []),
          ...(m === 'counter' ? [{ label: 'counter calls', value: calls }] : []),
          ...(m === 'counter' && flavour === 'local' ? [{ label: 'clashes', value: clashes }] : []),
        ],
        panels,
      };
    });

    const intro: Record<Method, string> = {
      snowflake: `Snowflake packs three things into one 64-bit number: the time in milliseconds (41 bits), the machine number (${MACHINE_BITS} bits) and a sequence for ids made in the same millisecond (here s = ${s} bits, so ${2 ** s} per millisecond per machine). Two machines can never make the same id, and ids sort by time.`,
      uuid: 'A version 4 UUID is 122 random bits (plus 6 fixed ones). Machines need no coordination at all; a clash is possible but so unlikely that it is ignored.',
      counter:
        flavour === 'central'
          ? 'Auto-increment with one shared counter: every id is the next number from a single database row. Simple and short ids – but every id needs a round trip, and all machines queue for the same lock.'
          : flavour === 'local'
            ? 'Auto-increment with a counter on each machine: fast, no network – but nothing stops two machines from counting 1, 2, 3 at the same time.'
            : `Auto-increment with ranges: a machine asks the shared counter for a block of ${BLOCK} numbers at once and hands them out locally. Unique, and the counter is asked ${BLOCK} times less often.`,
    };
    t.snap(
      `Goal: give every new record an id that no other record has – even when ${plural(n, 'machine')} each need ${plural(k, 'id')} in the same millisecond. ${intro[m]}`,
      -1,
      { machines: n, 'ids each': k, total },
    );

    for (let r = 0; r < k; r++)
      for (let i = 0; i < n; i++) {
        focus = i;
        flying = [];
        const nm = names[i];
        if (m === 'snowflake') {
          let waited = false;
          seq[i] += 1;
          if (seq[i] >= 2 ** s) {
            const used = 2 ** s;
            clock[i] += 1;
            seq[i] = 0;
            waits++;
            waited = true;
            t.snap(
              `${nm} needs another id, but its ${s}-bit sequence is used up: ${plural(used, 'id')} already made in millisecond ${clock[i] - 1}. It waits until millisecond ${clock[i]} and starts the sequence again at 0.`,
              2,
              { machine: i + 1, time: clock[i], sequence: 0 },
            );
          }
          const id = clock[i] * 2 ** (MACHINE_BITS + s) + (i + 1) * 2 ** s + seq[i];
          const key = String(id);
          if (seen.has(key)) clashes++;
          seen.add(key);
          made[i].push({ text: String(id), key, state: waited ? 'swap' : 'new' });
          newest = {
            label: `bits of ${id}`,
            rows: [
              'sign (1)',
              'time (last 12 of 41)',
              `machine (${MACHINE_BITS})`,
              `sequence (${s})`,
            ],
            parts: [
              pad(['0']),
              pad(bits(clock[i], 12)),
              pad(bits(i + 1, MACHINE_BITS)),
              pad(bits(seq[i], s)),
            ],
          };
          t.snap(
            `${nm}: time ${clock[i]} ms, machine ${i + 1}, sequence ${seq[i]} → id = ${clock[i]} · 2^${MACHINE_BITS + s} + ${i + 1} · 2^${s} + ${seq[i]} = ${id}. ${
              seq[i] === 0
                ? 'First id in this millisecond.'
                : `Sequence ${seq[i]}: the ${ordinal(seq[i] + 1)} id ${nm} makes in this millisecond.`
            }`,
            3,
            { machine: i + 1, time: clock[i], sequence: seq[i], id },
          );
        } else if (m === 'uuid') {
          const hex = Array.from({ length: 32 }, () => '0123456789abcdef'[randomInt(rand, 0, 15)]);
          hex[12] = '4';
          hex[16] = '89ab'[randomInt(rand, 0, 3)];
          const id = hex.join('');
          const groups = [
            id.slice(0, 8),
            id.slice(8, 12),
            id.slice(12, 16),
            id.slice(16, 20),
            id.slice(20),
          ];
          if (seen.has(id)) clashes++;
          seen.add(id);
          made[i].push({ text: `${id.slice(0, 8)}…`, key: id, state: 'new' });
          newest = { label: `newest UUID (made by ${nm})`, rows: ['hex'], parts: [groups] };
          const made1 = made.flat().length;
          t.snap(
            `${nm} draws 122 random bits and sets the version digit to 4 and the variant digit to ${hex[16]}: ${groups.join('-')}. It asks nobody.${made1 > 1 ? ` Chance that any two of the ${made1} UUIDs so far are equal ≈ ${made1}·${made1 - 1}/2 / 2^122 = ${odds(made1)}.` : ''}`,
            made1 === 1 ? 0 : 2,
            { machine: i + 1, uuid: groups.join('-'), 'clash odds': odds(made1) },
          );
        } else if (flavour === 'local') {
          const value = made[i].length + 1;
          const key = String(value);
          const twin = seen.has(key);
          if (twin) clashes++;
          seen.add(key);
          made[i].push({ text: key, key, state: twin ? 'removed' : 'new' });
          const others = names.filter((_, j) => j !== i && made[j].some((x) => x.key === key));
          t.snap(
            `${nm} adds 1 to its own counter and gets ${value}.${twin ? ` Clash! ${others.join(', ')} already handed out ${value}: two records now share one id.` : ' Nobody has used it yet – by luck, not by design.'}`,
            twin ? 1 : 0,
            { machine: i + 1, id: value, clashes },
          );
        } else if (flavour === 'central') {
          calls++;
          shared += 1;
          counterBusyUntil += 1;
          made[i].push({ text: String(shared), key: String(shared), state: 'new' });
          seen.add(String(shared));
          flying = [
            {
              id: `q${calls}`,
              from: nm,
              to: 'DB',
              label: String(shared),
              at: 0.5,
              state: 'active',
            },
          ];
          t.snap(
            `${nm} asks the shared counter and gets ${shared}. The counter serves one caller at a time (about 1 ms each, lock and write), so this answer is ready at ${counterBusyUntil} ms${calls > 1 ? `; ${plural(calls - 1, 'request')} went before it` : ''}.`,
            1,
            { machine: i + 1, id: shared, 'ready at ms': counterBusyUntil, calls },
          );
        } else {
          const b = block[i];
          if (b.next > b.end) {
            calls++;
            const lo = shared + 1;
            shared += BLOCK;
            block[i] = { next: lo, end: shared };
            flying = [
              {
                id: `q${calls}`,
                from: nm,
                to: 'DB',
                label: `${lo}–${shared}`,
                at: 0.5,
                state: 'active',
              },
            ];
            t.snap(
              `${nm} has no numbers left, so it asks the shared counter for a block: it gets ${lo}–${shared}, and the counter moves on to ${shared + 1}.`,
              0,
              { machine: i + 1, block: `${lo}–${shared}`, calls },
            );
            flying = [];
          }
          const value = block[i].next++;
          made[i].push({ text: String(value), key: String(value), state: 'new' });
          seen.add(String(value));
          t.snap(
            `${nm} hands out ${value} from its block without asking anyone (${block[i].end - value} left in the block).`,
            1,
            { machine: i + 1, id: value, calls },
          );
        }
        // only the newest id stays highlighted
        made[i] = made[i].map((x, j) =>
          j === made[i].length - 1 || x.state === 'removed' || x.state === 'swap'
            ? x
            : { ...x, state: undefined },
        );
      }
    focus = -1;
    flying = [];

    const distinct = seen.size;
    const unique = distinct === total;
    let summary: string;
    if (m === 'snowflake') {
      const done = Math.max(...clock);
      summary = `${total} ids, all different (${distinct} distinct). The machine bits keep machines apart and the sequence keeps ids of one millisecond apart. ${
        waits
          ? `${plural(waits, 'time')} a machine had used all ${2 ** s} sequence numbers and waited for the next millisecond (the last id came at ${done} ms).`
          : `No machine needed more than ${2 ** s} ids in one millisecond, so nobody waited.`
      } The ids grow with time, so new rows go to the end of an index.`;
    } else if (m === 'uuid') {
      const year = 1e9 * 365 * 24 * 3600;
      summary = `${total} UUIDs, ${unique ? 'all different' : `${total - distinct} clash`}, made with no coordination at all. Clash odds for these ${total}: ${odds(total)}. Even making a billion every second for a year (3.15 × 10^16) gives only ≈ ${sci((year * (year - 1)) / 2 / 2 ** 122)}; a 50% chance needs about 2.7 × 10^18 UUIDs. The price: 128 bits, and random ids scatter inserts all over an index.`;
    } else if (flavour === 'central') {
      summary = `${total} ids, all different and in order – but ${plural(calls, 'round trip')} to one counter, served one at a time: the last id was ready at ${counterBusyUntil} ms instead of ${START_MS} ms. The counter is a bottleneck and a single point of failure.`;
    } else if (flavour === 'local') {
      summary = `${total} ids but only ${distinct} different ${distinct === 1 ? 'value' : 'values'}: ${plural(clashes, 'clash', 'clashes')}. ${n > 1 ? 'Counters that do not coordinate hand out the same numbers.' : 'With one machine it works – add a second and the numbers repeat.'}`;
    } else {
      summary = `${total} ids, all different, with only ${plural(calls, 'call')} to the shared counter instead of ${total}. Ids are no longer in time order across machines, and numbers left in a block when a machine stops are skipped.`;
    }
    return t.finish(summary, -1, {
      ids: total,
      distinct,
      clashes: total - distinct,
      ...(m === 'snowflake' ? { waits } : {}),
      ...(m === 'counter' ? { 'counter calls': calls } : {}),
    });
  },
};

function method(text: string | undefined): Method {
  return text === 'uuid' || text === 'counter' ? text : 'snowflake';
}

function counter(text: string | undefined): Counter {
  return text === 'local' || text === 'ranges' ? text : 'central';
}

/** The lowest `width` bits of `x`, most significant first. */
function bits(x: number, width: number): string[] {
  return Array.from({ length: width }, (_, i) => String(Math.floor(x / 2 ** (width - 1 - i)) % 2));
}

const pad = (row: string[]): string[] => [...row, ...Array<string>(12 - row.length).fill('')];

/** Birthday estimate for `n` UUIDs: n(n − 1)/2 pairs, each equal with chance 2^−122. */
function odds(n: number): string {
  return n < 2 ? '0' : sci((n * (n - 1)) / 2 / 2 ** 122);
}

/** 9.35e-5 → "9.35 × 10^-5". */
function sci(x: number): string {
  const [m, e] = x.toExponential(2).split('e');
  return `${m} × 10^${Number(e)}`;
}

const ordinal = (n: number): string =>
  `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
