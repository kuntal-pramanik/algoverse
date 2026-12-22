import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellsPanel, Scene, SceneTracer, plural } from '../../../ui/scene-view/scene';

/** Table sizes used when the tables have to grow. */
const SIZES = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 47];
const MAX_KEYS = 20;

/** Home of `x` in table 1 or 2 when each table has `m` slots. */
export const cuckooHome = (x: number, table: 1 | 2, m: number): number =>
  table === 1 ? x % m : Math.floor(x / m) % m;

type Slot = number | null;

/** Two tables; every key lives in T1[h1(x)] or T2[h2(x)] – nowhere else. */
export class CuckooMachine implements Machine {
  private t1: Slot[];
  private t2: Slot[];
  private marks = new Map<string, VisualState>();
  private rehashes = 0;
  private hand: number | null = null;

  constructor(private m: number) {
    this.t1 = new Array<Slot>(m).fill(null);
    this.t2 = new Array<Slot>(m).fill(null);
  }

  /** Stored keys, ascending. */
  keys(): number[] {
    return [...this.t1, ...this.t2].filter((x): x is number => x !== null).sort((a, b) => a - b);
  }

  /** Every key sits in one of its two homes. */
  valid(): boolean {
    return (
      this.t1.every((x, i) => x === null || cuckooHome(x, 1, this.m) === i) &&
      this.t2.every((x, i) => x === null || cuckooHome(x, 2, this.m) === i)
    );
  }

  get size(): number {
    return this.m;
  }

  view(): Scene {
    const panel = (t: 1 | 2): CellsPanel => ({
      kind: 'cells',
      label: t === 1 ? 'table T1 – home h1(x) = x mod m' : 'table T2 – home h2(x) = ⌊x / m⌋ mod m',
      cells: (t === 1 ? this.t1 : this.t2).map((x, i) => ({
        id: i,
        value: x ?? '',
        empty: x === null,
        state: this.marks.get(`${t}:${i}`) ?? 'default',
        caption: String(i),
      })),
    });
    const n = this.keys().length;
    return {
      chips: [
        { label: 'm (slots per table)', value: this.m },
        { label: 'keys', value: n },
        { label: 'load', value: `${Math.round((100 * n) / (2 * this.m))} %` },
        { label: 'rehashes', value: this.rehashes },
        { label: 'in hand', value: this.hand ?? '–' },
      ],
      panels: [panel(1), panel(2)],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    const x = parseKey(text);
    this.marks = new Map();
    this.hand = null;
    if (id === 'lookup') return this.lookup(x);
    if (id === 'delete') return this.remove(x);
    return this.insert(x);
  }

  private where(x: number): [1 | 2, number] | null {
    const a = cuckooHome(x, 1, this.m);
    if (this.t1[a] === x) return [1, a];
    const b = cuckooHome(x, 2, this.m);
    if (this.t2[b] === x) return [2, b];
    return null;
  }

  private homes(x: number): string {
    const m = this.m;
    return `h1(${x}) = ${x} mod ${m} = ${x % m}, h2(${x}) = ⌊${x} / ${m}⌋ mod ${m} = ${Math.floor(x / m)} mod ${m} = ${cuckooHome(x, 2, m)}`;
  }

  private lookup(x: number): Frame<Scene>[] {
    const t = new SceneTracer(() => this.view());
    const a = cuckooHome(x, 1, this.m);
    const b = cuckooHome(x, 2, this.m);
    this.marks.set(`1:${a}`, 'compare');
    t.snap(
      `lookup(${x}): ${this.homes(x)}. A key can only be in these two slots, so a lookup never checks more than 2. First T1[${a}] = ${this.t1[a] ?? 'empty'}.`,
      0,
      { x, h1: a, h2: b },
    );
    if (this.t1[a] === x) {
      this.marks.set(`1:${a}`, 'found');
      return t.finish(`T1[${a}] holds ${x}: found after 1 probe.`, 1, {
        found: true,
        probes: 1,
      });
    }
    this.marks.set(`1:${a}`, 'muted');
    this.marks.set(`2:${b}`, 'compare');
    t.snap(`T1[${a}] is not ${x}. Check its other home T2[${b}] = ${this.t2[b] ?? 'empty'}.`, 2);
    const hit = this.t2[b] === x;
    this.marks.set(`2:${b}`, hit ? 'found' : 'muted');
    return t.finish(
      hit
        ? `T2[${b}] holds ${x}: found after 2 probes. That is the worst case – always O(1).`
        : `${x} is in neither home, so it is not stored. 2 probes, no matter how full the tables are.`,
      hit ? 2 : 3,
      { found: hit, probes: 2 },
    );
  }

  private remove(x: number): Frame<Scene>[] {
    const t = new SceneTracer(() => this.view());
    const at = this.where(x);
    const a = cuckooHome(x, 1, this.m);
    const b = cuckooHome(x, 2, this.m);
    this.marks.set(`1:${a}`, 'compare');
    this.marks.set(`2:${b}`, 'compare');
    t.snap(`delete(${x}): ${this.homes(x)}. Look in T1[${a}] and T2[${b}].`, 0, { x });
    if (!at) {
      this.marks = new Map();
      return t.finish(`${x} is in neither home: there is nothing to delete.`, 3, {
        deleted: false,
      });
    }
    const [table, i] = at;
    (table === 1 ? this.t1 : this.t2)[i] = null;
    this.marks = new Map([[`${table}:${i}`, 'removed']]);
    return t.finish(
      `${x} was in T${table}[${i}]: empty that slot. No other key has to move – unlike linear probing, there are no "tombstones".`,
      table === 1 ? 1 : 2,
      { deleted: true, keys: this.keys().length },
    );
  }

  private insert(x: number): Frame<Scene>[] {
    const found = this.where(x);
    if (found) throw new InputError(`${x} is already stored (in T${found[0]}[${found[1]}]).`);
    if (this.keys().length >= MAX_KEYS)
      throw new InputError(`The tables hold ${MAX_KEYS} keys already; delete one first.`);
    const t = new SceneTracer(() => this.view());
    t.snap(
      `insert(${x}): ${this.homes(x)}. If neither home were free we would still not search elsewhere: the newcomer takes a home and kicks the old key out to that key's other home.`,
      0,
      { x },
    );
    let cur = x;
    let table: 1 | 2 = 1;
    const maxKicks = 2 * this.m;
    const seen = new Map<string, number>();
    for (let kicks = 0; ; kicks++) {
      const tab = table === 1 ? this.t1 : this.t2;
      const i = cuckooHome(cur, table, this.m);
      const key = `${cur}@${table}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
      if (tab[i] === null) {
        tab[i] = cur;
        this.hand = null;
        this.marks = new Map([[`${table}:${i}`, 'new']]);
        return t.finish(
          `T${table}[${i}] is free: put ${cur} there. ${kicks === 0 ? `${x} went straight into its first home.` : `Done after ${plural(kicks, 'kick')}: every key moved only between its own two homes.`}`,
          2,
          { kicks, keys: this.keys().length },
        );
      }
      if (kicks >= maxKicks || (seen.get(key) ?? 0) > 2) {
        const loop = (seen.get(key) ?? 0) > 2;
        this.hand = cur;
        this.marks = new Map([[`${table}:${i}`, 'removed']]);
        t.snap(
          loop
            ? `${cur} has to go to T${table}[${i}] for the third time: the keys are chasing each other round a circle and the kicking would never end.`
            : `${kicks} kicks and still no free slot (the limit MaxLoop is 2m = ${maxKicks}). Give up on these hash functions.`,
          5,
          { kicks, inHand: cur },
        );
        return this.rehash(t, cur);
      }
      const old = tab[i]!;
      tab[i] = cur;
      this.hand = old;
      this.marks = new Map([[`${table}:${i}`, 'swap']]);
      const other: 1 | 2 = table === 1 ? 2 : 1;
      const j = cuckooHome(old, other, this.m);
      this.marks.set(`${other}:${j}`, 'compare');
      t.snap(
        `T${table}[${i}] holds ${old}. ${cur} takes the slot and kicks ${old} out (kick ${kicks + 1}). ${old}'s other home is T${other}[${j}] (${other === 1 ? `${old} mod ${this.m}` : `⌊${old} / ${this.m}⌋ mod ${this.m}`} = ${j}), which holds ${(other === 1 ? this.t1 : this.t2)[j] ?? 'nothing'}.`,
        3,
        { kicked: old, to: `T${other}[${j}]`, kicks: kicks + 1 },
      );
      cur = old;
      table = other;
      t.snap(`Carry ${cur} to table T${table} and try again.`, 4, { inHand: cur });
    }
  }

  /** Grows the tables until every key (and the homeless one) fits. */
  private rehash(t: SceneTracer, homeless: number): Frame<Scene>[] {
    const all = [...this.keys(), homeless];
    let m = this.m;
    for (;;) {
      m = SIZES.find((s) => s > m) ?? m + 2;
      const placed = placeAll(all, m);
      if (placed) {
        const old = this.m;
        this.m = m;
        [this.t1, this.t2] = placed;
        this.rehashes++;
        this.hand = null;
        const at = this.where(homeless)!;
        this.marks = new Map([[`${at[0]}:${at[1]}`, 'new']]);
        return t.finish(
          `Rehash: make both tables bigger (m = ${old} → ${m}), so h1 and h2 change, and insert all ${all.length} keys again. Now they all fit; ${homeless} is in the table too. A rehash costs O(n), but it is rare while the tables stay under half full (load ${Math.round((100 * all.length) / (2 * m))} %).`,
          5,
          { m, keys: all.length, rehashes: this.rehashes },
        );
      }
    }
  }
}

/** Inserts the keys into two fresh tables of size m, or returns null if one insert loops. */
export function placeAll(keys: readonly number[], m: number): [Slot[], Slot[]] | null {
  const t1 = new Array<Slot>(m).fill(null);
  const t2 = new Array<Slot>(m).fill(null);
  for (const x of keys) {
    let cur = x;
    let table: 1 | 2 = 1;
    let ok = false;
    for (let kicks = 0; kicks <= 2 * m + 2; kicks++) {
      const tab = table === 1 ? t1 : t2;
      const i = cuckooHome(cur, table, m);
      const old = tab[i];
      tab[i] = cur;
      if (old === null) {
        ok = true;
        break;
      }
      cur = old;
      table = table === 1 ? 2 : 1;
    }
    if (!ok) return null;
  }
  return [t1, t2];
}

function parseKey(text: string): number {
  const t = text.trim();
  if (!/^\d{1,3}$/.test(t)) throw new InputError('Type one whole number from 0 to 999, e.g. 42.');
  return Number(t);
}

export const CUCKOO_HASHING: StructureScenario = {
  kind: 'structure',
  topicId: 'cuckoo-hashing',
  legend: [
    { state: 'compare', label: 'A home being checked' },
    { state: 'swap', label: 'Newcomer took the slot' },
    { state: 'new', label: 'Key settled' },
    { state: 'found', label: 'Found' },
    { state: 'removed', label: 'Deleted, or no way out' },
    { state: 'muted', label: 'Checked, not there' },
  ],
  fields: [
    {
      id: 'size',
      label: 'Slots per table m (starting size)',
      kind: 'number',
      default: '7',
      min: 3,
      max: 13,
    },
  ],
  ops: [
    { id: 'insert', label: 'Insert', needsValue: true },
    { id: 'lookup', label: 'Lookup', needsValue: true, read: true },
    { id: 'delete', label: 'Delete', needsValue: true },
  ],
  valueLabel: 'Key (0–999)',
  valuePlaceholder: '42',
  help: 'Every key has exactly two possible homes: one in T1 and one in T2. Lookups check just those two. An insert into a taken home kicks the old key to its other home, which may kick another, like a cuckoo chick pushing eggs out of the nest.',
  code: {
    insert: [
      'insert(x): if x is in T1[h1(x)] or T2[h2(x)]: it is already stored',
      '  t ← 1; repeat at most MaxLoop times:',
      '    if T_t[h_t(x)] is empty: put x there; done',
      '    swap x with the key in T_t[h_t(x)]  (the old key is kicked out)',
      '    t ← the other table  (the kicked key goes to its other home)',
      '  circle or too many kicks: rehash – bigger tables, insert every key again',
    ],
    lookup: [
      'lookup(x): compute h1(x) and h2(x)',
      '  if T1[h1(x)] = x: found',
      '  if T2[h2(x)] = x: found',
      '  otherwise x is not stored – only 2 slots are ever checked',
    ],
    delete: [
      'delete(x): compute h1(x) and h2(x)',
      '  if T1[h1(x)] = x: empty that slot',
      '  else if T2[h2(x)] = x: empty that slot',
      '  otherwise there is nothing to delete',
    ],
  },
  initial: [
    ['insert', '20'],
    ['insert', '50'],
    ['insert', '53'],
    ['insert', '75'],
    ['insert', '100'],
    ['insert', '67'],
    ['insert', '105'],
    ['insert', '3'],
    ['insert', '36'],
  ],
  randomValue: (rand) => String(randomInt(rand, 0, 199)),
  create: (v) => new CuckooMachine(parseOneInt(v['size'], 'the table size m', 3, 13)),
};
