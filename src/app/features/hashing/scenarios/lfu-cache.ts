import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer } from '../../../ui/scene-view/scene';

interface Entry {
  readonly value: string;
  readonly freq: number;
}

/** Least-frequently-used cache: one LRU list of keys per use count. */
export class LfuMachine implements Machine {
  private entries = new Map<string, Entry>();
  /** freq → keys, least recently used first. */
  private lists = new Map<number, string[]>();
  private minFreq = 0;
  private marks: Record<string, VisualState> = {};
  private gone: string[] = [];
  private hits = 0;
  private misses = 0;

  constructor(private readonly capacity: number) {}

  /** Stored `key=value` pairs, for checks. */
  contents(): Record<string, string> {
    return Object.fromEntries([...this.entries].map(([k, e]) => [k, e.value]));
  }

  view(): Scene {
    const freqs = [...this.lists.keys()].sort((a, b) => a - b);
    return {
      chips: [
        { label: 'size', value: `${this.entries.size} / ${this.capacity}` },
        { label: 'minFreq', value: this.minFreq || '–' },
        { label: 'hits', value: this.hits },
        { label: 'misses', value: this.misses },
      ],
      panels: freqs.length
        ? freqs.map((f) => ({
            kind: 'cells' as const,
            label: `used ${f}× (oldest → newest)`,
            size: 58,
            cells: this.lists.get(f)!.map((k) => ({
              id: k,
              value: `${k}=${this.entries.get(k)!.value}`,
              state: this.marks[k] ?? 'default',
              caption: '',
            })),
          }))
        : [{ kind: 'cells', label: 'cache', cells: [] }],
    };
  }

  op(id: string, text: string) {
    this.marks = {};
    this.gone = [];
    return id === 'put' ? this.put(text) : this.get(text);
  }

  private get(text: string) {
    const key = parseKey(text);
    const t = new SceneTracer(() => this.view());
    const e = this.entries.get(key);
    if (e) this.marks = { [key]: 'compare' };
    t.snap(`get(${key}): look the key up in the hash map.`, 0, { key });
    if (!e) {
      this.misses++;
      return t.finish(`${key} is not in the cache: a miss. Nothing changes.`, 1, { hit: false });
    }
    this.hits++;
    this.touch(t, key);
    return t.finish(
      `Hit: ${key} = ${e.value}. Every step was a hash lookup or a list move, so get is O(1).`,
      5,
      { hit: true, value: e.value },
    );
  }

  private put(text: string) {
    const m = /^([a-z0-9]{1,3})\s*[= :]\s*(-?\d{1,3})$/i.exec(text.trim());
    if (!m) throw new InputError('Write key=value, e.g. A=5 (short key, number up to 3 digits).');
    const key = m[1].toUpperCase();
    const value = m[2];
    const t = new SceneTracer(() => this.view());
    t.snap(
      `put(${key}, ${value}): store the pair. When the cache is full, LFU evicts the key that was used least often; among equals, the one unused for longest.`,
      0,
      { key, value },
    );
    const old = this.entries.get(key);
    if (old) {
      this.entries.set(key, { ...old, value });
      this.marks = { [key]: 'compare' };
      t.snap(`${key} is already cached: overwrite its value and count it as a use.`, 1);
      this.touch(t, key);
      return t.finish(`${key} = ${value} is updated.`, 1, { size: this.entries.size });
    }
    if (this.entries.size === this.capacity) {
      const list = this.lists.get(this.minFreq)!;
      const victim = list[0];
      this.marks = { [victim]: 'removed' };
      t.snap(
        `The cache is full. The lowest use count is minFreq = ${this.minFreq}; the oldest key in that list is ${victim}. Evict it.`,
        3,
        { minFreq: this.minFreq, victim },
      );
      this.gone = [victim];
      this.entries.delete(victim);
      this.remove(this.minFreq, victim);
    }
    this.entries.set(key, { value, freq: 1 });
    this.lists.set(1, [...(this.lists.get(1) ?? []), key]);
    this.minFreq = 1;
    this.marks = { [key]: 'new' };
    return t.finish(
      `${key} = ${value} is stored with use count 1, so minFreq is 1 again.${this.gone.length ? ` ${this.gone[0]} had to leave.` : ''}`,
      4,
      { size: this.entries.size, minFreq: 1 },
    );
  }

  /** Moves a key from its use-count list to the next one. */
  private touch(t: SceneTracer, key: string): void {
    const e = this.entries.get(key)!;
    this.remove(e.freq, key);
    if (this.minFreq === e.freq && !this.lists.has(e.freq)) this.minFreq++;
    const freq = e.freq + 1;
    this.entries.set(key, { ...e, freq });
    this.lists.set(freq, [...(this.lists.get(freq) ?? []), key]);
    this.marks = { [key]: 'found' };
    t.snap(
      `${key} was used again: move it from the "${e.freq}×" list to the end of the "${freq}×" list. minFreq is ${this.minFreq}.`,
      3,
      { freq, minFreq: this.minFreq },
    );
  }

  private remove(freq: number, key: string): void {
    const rest = this.lists.get(freq)!.filter((k) => k !== key);
    if (rest.length) this.lists.set(freq, rest);
    else this.lists.delete(freq);
  }
}

function parseKey(text: string): string {
  const key = text.trim().toUpperCase();
  if (!/^[A-Z0-9]{1,3}$/.test(key)) throw new InputError('To read, type just a key, e.g. A.');
  return key;
}

export const LFU_CACHE: StructureScenario = {
  kind: 'structure',
  topicId: 'lfu-cache',
  legend: [
    { state: 'compare', label: 'Looked up' },
    { state: 'found', label: 'Moved to a higher count' },
    { state: 'new', label: 'Just stored' },
    { state: 'removed', label: 'Evicted' },
  ],
  fields: [{ id: 'capacity', label: 'Capacity', kind: 'number', default: '3', min: 1, max: 8 }],
  ops: [
    { id: 'put', label: 'Put', needsValue: true },
    { id: 'get', label: 'Get', needsValue: true },
  ],
  valueLabel: 'Key=value to put, or a key to get',
  valuePlaceholder: 'A=5',
  code: {
    put: [
      'put(key, value):',
      '  if key is cached: overwrite the value; touch(key); return',
      '  if size = capacity',
      '    evict the oldest key in list[minFreq]',
      '  store key in list[1]; minFreq ← 1',
    ],
    get: [
      'get(key):',
      '  if key is not cached: return "miss"',
      '  remove key from list[freq]',
      '  if that list is empty and freq = minFreq: minFreq++',
      '  append key to list[freq + 1]',
      '  return value',
    ],
  },
  initial: [
    ['put', 'A=1'],
    ['put', 'B=2'],
    ['get', 'A'],
    ['put', 'C=3'],
    ['get', 'C'],
    ['put', 'D=4'],
  ],
  randomValue: (rand) => `${'ABCDEF'[randomInt(rand, 0, 5)]}=${randomInt(rand, 1, 99)}`,
  create: (v) => new LfuMachine(parseOneInt(v['capacity'], 'the capacity', 1, 8)),
};
