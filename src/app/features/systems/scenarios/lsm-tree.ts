import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, plural } from '../../../ui/scene-view/scene';

const TOMB = '✕';
/** Level 0 is merged into level 1 when it reaches this many tables. */
const L0_LIMIT = 3;

type Entry = readonly [key: string, value: string];
interface Table {
  readonly id: number;
  readonly rows: readonly Entry[];
}

const sorted = (m: ReadonlyMap<string, string>): Entry[] =>
  [...m].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));

export class LsmMachine implements Machine {
  private mem = new Map<string, string>();
  /** Newest table first. */
  private l0: Table[] = [];
  private l1: Table | null = null;
  private seq = 0;
  private marks: Record<string, VisualState> = {};

  constructor(private readonly capacity: number) {}

  read(key: string): string | undefined {
    for (const rows of [sorted(this.mem), ...this.tables().map((t) => t.rows)]) {
      const hit = rows.find(([k]) => k === key);
      if (hit) return hit[1] === TOMB ? undefined : hit[1];
    }
    return undefined;
  }

  private tables(): Table[] {
    return this.l1 ? [...this.l0, this.l1] : this.l0;
  }

  view(): Scene {
    const row = (label: string, prefix: string, rows: readonly Entry[]) => ({
      kind: 'cells' as const,
      label,
      size: 58,
      cells: rows.map(([k, v]) => ({
        id: k,
        value: `${k}=${v}`,
        caption: '',
        state: this.marks[`${prefix}:${k}`] ?? this.marks[prefix] ?? ('default' as const),
      })),
    });
    return {
      chips: [
        { label: 'memtable', value: `${this.mem.size} / ${this.capacity}` },
        { label: 'files on disk', value: this.tables().length },
      ],
      panels: [
        row('memory: memtable (sorted)', 'mem', sorted(this.mem)),
        ...this.l0.map((t) =>
          row(
            `disk, level 0: file ${t.id}${t === this.l0[0] ? ' (newest)' : ''}`,
            `t${t.id}`,
            t.rows,
          ),
        ),
        ...(this.l1
          ? [row(`disk, level 1: file ${this.l1.id} (merged)`, `t${this.l1.id}`, this.l1.rows)]
          : []),
      ],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    this.marks = {};
    const t = new SceneTracer(() => this.view());
    if (id === 'put') {
      const pairs = text.split(/[\s,;]+/).filter(Boolean);
      if (pairs.length > 12) throw new InputError('Please write at most 12 pairs at once.');
      const entries = pairs.map((p): Entry => {
        const m = /^([a-z0-9]{1,3})=([a-z0-9]{1,3})$/i.exec(p);
        if (!m) throw new InputError(`"${p}": write key=value, e.g. k1=7.`);
        return [m[1].toLowerCase(), m[2]];
      });
      t.snap(
        'Put: never change files on disk. Write into a small sorted table in memory – fast, because nothing has to be searched or moved on disk.',
        0,
      );
      for (const [k, v] of entries) this.write(t, k, v);
      this.marks = {};
      return t.finish(
        `${plural(entries.length, 'write')} done. ${plural(this.tables().length, 'file')} on disk, each written in one go from start to end.`,
        4,
        { files: this.tables().length },
      );
    }
    const key = text.trim().toLowerCase();
    if (!/^[a-z0-9]{1,3}$/.test(key)) throw new InputError('Type a single key, e.g. k1.');
    if (id === 'delete') {
      t.snap(
        `Delete ${key}: older files may still contain it and cannot be changed. So write a marker (${TOMB}, a "tombstone") that hides every older value.`,
        0,
        { key },
      );
      this.write(t, key, TOMB);
      this.marks = {};
      return t.finish(
        `${key} counts as deleted. The old values vanish for good in the next merge.`,
        4,
      );
    }
    return this.get(t, key);
  }

  private write(t: SceneTracer, key: string, value: string): void {
    const old = this.mem.has(key);
    this.mem.set(key, value);
    this.marks = { [`mem:${key}`]: value === TOMB ? 'removed' : 'new' };
    t.snap(
      `${key}=${value} goes into the memtable${old ? ', replacing its older entry there' : ''} (${this.mem.size} of ${this.capacity}).`,
      1,
      { key, value },
    );
    if (this.mem.size < this.capacity) return;
    const table: Table = { id: ++this.seq, rows: sorted(this.mem) };
    this.mem = new Map();
    this.l0 = [table, ...this.l0];
    this.marks = { [`t${table.id}`]: 'active' };
    t.snap(
      `The memtable is full: flush it as sorted file ${table.id} and start an empty one. The file is never changed again.`,
      2,
      { file: table.id },
    );
    if (this.l0.length < L0_LIMIT) return;
    this.marks = Object.fromEntries(this.tables().map((x) => [`t${x.id}`, 'compare' as const]));
    t.snap(
      `Level 0 has ${this.l0.length} files, and a read may have to look into each of them. Time for a compaction: merge them all, like the merge step of merge sort.`,
      3,
    );
    const merged = new Map<string, string>();
    const count = this.tables().reduce((s, x) => s + x.rows.length, 0);
    // oldest first, so newer values overwrite older ones
    for (const x of [...this.tables()].reverse()) for (const [k, v] of x.rows) merged.set(k, v);
    const live = new Map([...merged].filter(([, v]) => v !== TOMB));
    this.l0 = [];
    this.l1 = live.size ? { id: ++this.seq, rows: sorted(live) } : null;
    this.marks = this.l1 ? { [`t${this.l1.id}`]: 'found' } : {};
    t.snap(
      `For each key only the newest value survives, and deleted keys are dropped: ${count} entries became ${live.size}.`,
      3,
      { before: count, after: live.size },
    );
  }

  private get(t: SceneTracer, key: string): Frame<Scene>[] {
    t.snap(
      `Get ${key}: search from new to old – memtable, then level 0 (newest file first), then level 1. The first hit is the current value.`,
      0,
      { key },
    );
    const places: { prefix: string; name: string; rows: readonly Entry[] }[] = [
      { prefix: 'mem', name: 'the memtable', rows: sorted(this.mem) },
      ...this.tables().map((x) => ({ prefix: `t${x.id}`, name: `file ${x.id}`, rows: x.rows })),
    ];
    let looked = 0;
    for (const p of places) {
      looked++;
      const hit = p.rows.find(([k]) => k === key);
      if (hit) {
        this.marks[`${p.prefix}:${key}`] = hit[1] === TOMB ? 'removed' : 'found';
        return t.finish(
          hit[1] === TOMB
            ? `${p.name} has a deletion marker for ${key}: it is deleted. Older values below do not matter.`
            : `Found in ${p.name}: ${key} = ${hit[1]}, after looking in ${plural(looked, 'place')}. Older values further down are ignored.`,
          2,
          { value: hit[1] === TOMB ? 'deleted' : hit[1], looked },
        );
      }
      this.marks[p.prefix] = 'muted';
      t.snap(
        `${key} is not in ${p.name} (binary search in the sorted rows). Go on to the next older place.`,
        1,
        { looked },
      );
    }
    return t.finish(
      `${key} does not exist – and we had to look everywhere to know that. Real systems put a Bloom filter in front of each file to skip most of these lookups.`,
      3,
      { value: 'none', looked },
    );
  }
}

export const LSM_TREE: StructureScenario = {
  kind: 'structure',
  topicId: 'lsm-tree',
  legend: [
    { state: 'new', label: 'Just written' },
    { state: 'active', label: 'Flushed file' },
    { state: 'compare', label: 'Being merged' },
    { state: 'found', label: 'Found / merged' },
    { state: 'removed', label: 'Deletion marker' },
    { state: 'muted', label: 'Searched, not there' },
  ],
  fields: [
    { id: 'capacity', label: 'Memtable size', kind: 'number', default: '3', min: 2, max: 6 },
  ],
  ops: [
    { id: 'put', label: 'Put', needsValue: true },
    { id: 'get', label: 'Get', needsValue: true, read: true },
    { id: 'delete', label: 'Delete', needsValue: true },
  ],
  valueLabel: 'key=value pairs, or one key',
  valuePlaceholder: 'a=1, b=2  or  a',
  code: {
    put: [
      'put(key, value):',
      '  memtable[key] ← value',
      '  memtable full: write it as a sorted file to level 0',
      '  too many files in level 0: merge all into level 1',
      'done',
    ],
    get: [
      'get(key): look in memtable, level 0 new → old, level 1',
      '  not here: try the next older place',
      '  found: return it (marker → deleted)',
      'nowhere: the key does not exist',
    ],
    delete: [
      'delete(key) = put(key, ✕)',
      '  memtable[key] ← ✕',
      '  memtable full: write it as a sorted file to level 0',
      '  too many files in level 0: merge all into level 1',
      'done',
    ],
  },
  initial: [
    ['put', 'd=4, a=1, c=3, b=7'],
    ['delete', 'a'],
    ['put', 'e=5, c=9, f=6, b=2'],
    ['get', 'c'],
  ],
  randomValue: (rand) => `${'abcdefgh'[randomInt(rand, 0, 7)]}=${randomInt(rand, 1, 99)}`,
  create: (v) => new LsmMachine(parseOneInt(v['capacity'], 'the memtable size', 2, 6)),
};
