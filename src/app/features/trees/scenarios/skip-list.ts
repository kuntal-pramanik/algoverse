import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { parseInts, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, graphPanel, plural } from '../../../ui/scene-view/scene';

const MAX_LEVEL = 4;
const MAX_KEYS = 14;

interface Tower {
  readonly key: number;
  readonly height: number;
}

/** Sorted towers; `towers[i]` appears on levels 0 … height − 1. */
export class SkipListMachine implements Machine {
  private towers: Tower[] = [];
  private marks: Record<string, VisualState> = {};
  private readonly rand = seededRandom(21);
  private hops = 0;

  keys(): number[] {
    return this.towers.map((t) => t.key);
  }

  view(): Scene {
    const columns: Tower[] = [{ key: -Infinity, height: this.levels() }, ...this.towers];
    const id = (t: Tower, level: number) => `${t.key === -Infinity ? 'H' : t.key}@${level}`;
    const nodes = columns.flatMap((t, x) =>
      Array.from({ length: t.height }, (_, level) => ({
        id: id(t, level),
        x: x * 66,
        y: (MAX_LEVEL - level) * 56,
        label: t.key === -Infinity ? 'H' : String(t.key),
        shape: 'rect' as const,
        state: this.marks[id(t, level)] ?? (t.key === -Infinity ? ('muted' as const) : 'default'),
      })),
    );
    const edges = Array.from({ length: this.levels() }, (_, level) => {
      const row = columns.filter((t) => t.height > level);
      return row.slice(1).map((t, i) => ({
        id: `${id(row[i], level)}>`,
        from: id(row[i], level),
        to: id(t, level),
        directed: true,
        state: this.marks[id(t, level)] === 'path' ? ('path' as const) : ('default' as const),
      }));
    }).flat();
    return {
      chips: [
        { label: 'keys', value: this.towers.length },
        { label: 'levels', value: this.levels() },
        { label: 'hops', value: this.hops },
      ],
      panels: [
        graphPanel(
          'skip list (level 0 holds every key)',
          this.towers.length ? nodes : [],
          edges,
          18,
        ),
      ],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    const keys =
      id === 'insert'
        ? parseInts(text, { what: 'keys', maxCount: 10, lo: 0, hi: 999 })
        : [parseOneInt(text, 'the key', 0, 999)];
    const t = new SceneTracer(() => this.view());
    this.marks = {};
    this.hops = 0;
    if (id === 'insert') {
      t.snap(
        'Insert: search for the place first, then flip coins to decide how tall the new tower is. The random heights keep the express lanes balanced without any rotations.',
        0,
      );
      for (const k of keys) this.insert(t, k);
      this.marks = {};
      return t.finish(
        `The list now holds ${plural(this.towers.length, 'key')}, sorted on every level.`,
        4,
        {
          keys: this.towers.length,
        },
      );
    }
    const key = keys[0];
    t.snap(
      `${id === 'delete' ? 'Delete' : 'Search'} ${key}: start at the top-left. The upper levels are express lanes that skip many keys at once.`,
      0,
      { key },
    );
    const found = this.walk(t, key);
    if (!found)
      return t.finish(`${key} is not in the list. That took ${plural(this.hops, 'hop')}.`, 5, {
        found: false,
        hops: this.hops,
      });
    if (id === 'search')
      return t.finish(
        `Found ${key} after ${plural(this.hops, 'hop')}; a plain linked list would need ${this.keys().indexOf(key) + 1}.`,
        4,
        { found: true, hops: this.hops },
      );
    const tower = this.towers.find((x) => x.key === key)!;
    for (let l = 0; l < tower.height; l++) this.marks[`${key}@${l}`] = 'removed';
    t.snap(
      `Unlink the tower of ${key} from ${plural(tower.height, 'level')}: each left neighbour now points past it.`,
      4,
    );
    this.towers = this.towers.filter((x) => x !== tower);
    this.marks = {};
    return t.finish(`${key} is gone. No other tower had to change.`, 5, {
      keys: this.towers.length,
    });
  }

  private levels(): number {
    return Math.max(1, ...this.towers.map((t) => t.height));
  }

  private insert(t: SceneTracer, key: number): void {
    this.marks = {};
    if (this.towers.some((x) => x.key === key)) {
      t.snap(`${key} is already in the list – skip it.`, 1, { key });
      return;
    }
    if (this.towers.length >= MAX_KEYS) {
      t.snap(`The drawing is full (${MAX_KEYS} keys). Delete a key before adding ${key}.`, 1);
      return;
    }
    this.walk(t, key);
    let height = 1;
    let flips = '';
    while (height < MAX_LEVEL && this.rand() < 0.5) {
      height++;
      flips += 'heads, ';
    }
    flips += height === MAX_LEVEL ? 'stop at the top level' : 'tails';
    this.towers = [...this.towers, { key, height }].sort((a, b) => a.key - b.key);
    this.marks = {};
    for (let l = 0; l < height; l++) this.marks[`${key}@${l}`] = 'new';
    t.snap(
      `Flip coins for ${key}: ${flips} → ${plural(height, 'level')}. Link the tower in between its neighbours on each of them.`,
      3,
      { key, height },
    );
  }

  /** Walks right and down to `key`; true when the key exists. */
  private walk(t: SceneTracer, key: number): boolean {
    this.marks = {};
    let at: Tower = { key: -Infinity, height: this.levels() };
    const name = (x: Tower) => (x.key === -Infinity ? 'H' : String(x.key));
    for (let level = this.levels() - 1; level >= 0; level--) {
      for (;;) {
        const next = this.towers.find((x) => x.key > at.key && x.height > level);
        this.marks[`${name(at)}@${level}`] = 'path';
        if (!next) {
          if (this.towers.length)
            t.snap(`Level ${level}: nothing further right of ${name(at)}, so go down.`, 2, {
              level,
            });
          break;
        }
        this.hops++;
        if (next.key <= key) {
          at = next;
          this.marks[`${name(at)}@${level}`] = next.key === key ? 'found' : 'path';
          t.snap(
            next.key === key
              ? `Level ${level}: the next key is ${key} – that is it.`
              : `Level ${level}: ${next.key} < ${key}, so jump right to ${next.key}.`,
            1,
            { level, at: name(at), hops: this.hops },
          );
          if (next.key === key) return true;
          continue;
        }
        const cell = `${next.key}@${level}`;
        const old = this.marks[cell];
        this.marks[cell] = 'compare';
        t.snap(`Level ${level}: ${next.key} > ${key} would be too far, so go down.`, 2, {
          level,
          at: name(at),
          hops: this.hops,
        });
        if (old) this.marks[cell] = old;
        else delete this.marks[cell];
        break;
      }
    }
    return false;
  }
}

const WALK = [
  'at ← head; level ← top',
  '  while next(at, level) ≤ key: at ← next   ▸ jump right',
  '  otherwise: level ← level − 1            ▸ go down',
];

export const SKIP_LIST: StructureScenario = {
  kind: 'structure',
  topicId: 'skip-list',
  legend: [
    { state: 'path', label: 'Search path' },
    { state: 'compare', label: 'Too far' },
    { state: 'found', label: 'Found' },
    { state: 'new', label: 'New tower' },
    { state: 'removed', label: 'Being removed' },
  ],
  fields: [],
  ops: [
    { id: 'insert', label: 'Insert', needsValue: true },
    { id: 'search', label: 'Search', needsValue: true, read: true },
    { id: 'delete', label: 'Delete', needsValue: true },
  ],
  valueLabel: 'Key (insert accepts several)',
  valuePlaceholder: '17',
  code: {
    insert: [
      ...WALK,
      'height ← 1; while coin = heads: height++',
      'link the tower on levels 0 … height − 1',
    ],
    search: [...WALK, 'until level < 0', 'key found', 'not found'],
    delete: [...WALK, 'until level < 0', 'unlink the tower on each of its levels', 'done'],
  },
  initial: [
    ['insert', '3, 7, 12, 19, 25, 31, 42, 50'],
    ['search', '42'],
  ],
  randomValue: (rand) => String(randomInt(rand, 1, 99)),
  create: () => new SkipListMachine(),
};
