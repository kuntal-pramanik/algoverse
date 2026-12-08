import { Injectable } from '@angular/core';
import { FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { LruEntry, LruModel, LruState, Results } from '../models/cache';

export const LRU_CODE = {
  get: [
    'get(key):',
    '  if key not in map: miss → return −1',
    '  node ← map[key]',
    '  unlink node; insert it right after HEAD   ▸ now most recent',
    '  hit → return node.value',
  ],
  put: [
    'put(key, value):',
    '  if key in map: update value; move node to front; return',
    '  if size = capacity:',
    '    lru ← TAIL.prev; unlink lru; delete map[lru.key]   ▸ evict',
    '  node ← new Node(key, value); insert after HEAD',
    '  map[key] ← node',
  ],
};

export const LRU_MAX_CAPACITY = 6;
const GAP = 112;
const HEAD = 'head';
const TAIL = 'tail';
type Vars = Record<string, VarValue>;
type Result = Results<LruModel, LruState>;

export const lruAddress = (id: number): string =>
  '0x' + (0x3c0 + id * 0x18).toString(16).toUpperCase();

/** Reference implementation used by specs (Map keeps insertion order). */
export class ReferenceLru {
  private readonly map = new Map<number, number>();
  constructor(private readonly capacity: number) {}
  get(k: number): number {
    if (!this.map.has(k)) return -1;
    const v = this.map.get(k)!;
    this.map.delete(k);
    this.map.set(k, v);
    return v;
  }
  put(k: number, v: number): void {
    if (this.map.has(k)) this.map.delete(k);
    else if (this.map.size === this.capacity) this.map.delete(this.map.keys().next().value!);
    this.map.set(k, v);
  }
  /** Most recent first. */
  keys(): number[] {
    return [...this.map.keys()].reverse();
  }
}

/** LRU cache = hash map (O(1) lookup) + doubly linked list (O(1) reordering). */
@Injectable({ providedIn: 'root' })
export class LruEngine {
  create(capacity: number, pairs: readonly [number, number][] = []): LruModel {
    let m: LruModel = { capacity, entries: [], nextId: 0, hits: 0, misses: 0 };
    for (const [k, v] of pairs) m = this.put(m, k, v).model;
    return { ...m, hits: 0, misses: 0 };
  }

  view(
    m: LruModel,
    states: ReadonlyMap<number | string, VisualState> = new Map(),
    order: readonly LruEntry[] = m.entries,
    hotMap?: number,
  ): LruState {
    const nodes: GraphNodeDatum[] = [
      {
        id: HEAD,
        x: 30,
        y: 70,
        label: 'HEAD',
        shape: 'rect',
        state: 'muted',
        sub: 'most recent →',
      },
      ...order.map((e, i) => ({
        id: e.id,
        x: 30 + (i + 1) * GAP,
        y: 70,
        label: `${e.key}:${e.value}`,
        shape: 'rect' as const,
        state: states.get(e.id) ?? 'default',
        sub: lruAddress(e.id),
      })),
      {
        id: TAIL,
        x: 30 + (order.length + 1) * GAP,
        y: 70,
        label: 'TAIL',
        shape: 'rect',
        state: 'muted',
        sub: '← evict here',
      },
    ];
    const chain: (number | string)[] = [HEAD, ...order.map((e) => e.id), TAIL];
    const edges: GraphEdgeDatum[] = [];
    for (let i = 0; i + 1 < chain.length; i++) {
      edges.push({
        id: `n${chain[i]}`,
        from: chain[i],
        to: chain[i + 1],
        directed: true,
        curve: 12,
        state: 'default',
      });
      edges.push({
        id: `p${chain[i + 1]}`,
        from: chain[i + 1],
        to: chain[i],
        directed: true,
        curve: 12,
        dashed: true,
        state: 'muted',
      });
    }
    const map = [...m.entries]
      .sort((a, b) => a.key - b.key)
      .map((e) => ({
        id: `k${e.id}`,
        value: `${e.key} → ${lruAddress(e.id)}`,
        caption: `key ${e.key}`,
        state: (hotMap === e.key ? 'found' : undefined) as VisualState | undefined,
      }));
    return { nodes, edges, map, hits: m.hits, misses: m.misses };
  }

  get(m: LruModel, key: number): Result & { value: number } {
    const rec = new FrameRecorder<LruState>();
    const snap = (
      model: LruModel,
      note: string,
      line: number,
      states: Map<number | string, VisualState>,
      vars: Vars,
      hotMap?: number,
    ) => rec.add({ state: this.view(model, states, model.entries, hotMap), note, line, vars });
    snap(
      m,
      `Goal: read key ${key}. The hash map answers "is it cached, and where?" in O(1); the linked list keeps entries ordered by recency so moving one is also O(1).`,
      0,
      new Map(),
      { key },
    );
    const entry = m.entries.find((e) => e.key === key);
    if (!entry) {
      const model = { ...m, misses: m.misses + 1 };
      snap(
        model,
        `Key ${key} is not in the map → cache miss, return −1. (A real system would now fetch it from the slow source and put() it.)`,
        1,
        new Map(),
        { key, result: -1, misses: model.misses },
      );
      return { model, frames: rec.frames(), code: LRU_CODE.get, value: -1 };
    }
    snap(
      m,
      `map[${key}] → node at ${lruAddress(entry.id)} holding ${entry.key}:${entry.value}. Cache hit!`,
      2,
      new Map([[entry.id, 'found']]),
      { key, node: lruAddress(entry.id) },
      key,
    );
    const reordered = [entry, ...m.entries.filter((e) => e !== entry)];
    const model: LruModel = { ...m, entries: reordered, hits: m.hits + 1 };
    if (m.entries[0] === entry) {
      snap(
        model,
        `It is already right after HEAD (most recent) – nothing to move. Return ${entry.value}.`,
        4,
        new Map([[entry.id, 'found']]),
        { key, result: entry.value, hits: model.hits },
      );
    } else {
      snap(
        m,
        `Unlink it: its neighbours now point at each other (prev.next ← next, next.prev ← prev).`,
        3,
        new Map([[entry.id, 'swap']]),
        { key },
      );
      snap(
        model,
        `Insert it right after HEAD – it is now the most recently used. Return ${entry.value}.`,
        4,
        new Map([[entry.id, 'new']]),
        { key, result: entry.value, hits: model.hits },
      );
    }
    return { model, frames: rec.frames(), code: LRU_CODE.get, value: entry.value };
  }

  put(m: LruModel, key: number, value: number): Result & { evicted: number | null } {
    const rec = new FrameRecorder<LruState>();
    const snap = (
      model: LruModel,
      note: string,
      line: number,
      states: Map<number | string, VisualState>,
      vars: Vars,
      order?: LruEntry[],
      hotMap?: number,
    ) =>
      rec.add({
        state: this.view(model, states, order ?? model.entries, hotMap),
        note,
        line,
        vars,
      });
    snap(
      m,
      `Goal: store ${key} = ${value}. New or updated entries always become the most recent; if the cache is full (${m.entries.length}/${m.capacity}) the least recent entry at the tail is evicted.`,
      0,
      new Map(),
      { key, value, size: m.entries.length, capacity: m.capacity },
    );
    const existing = m.entries.find((e) => e.key === key);
    if (existing) {
      const updated: LruEntry = { ...existing, value };
      const model: LruModel = {
        ...m,
        entries: [updated, ...m.entries.filter((e) => e !== existing)],
      };
      snap(
        model,
        `Key ${key} is already cached: overwrite its value (${existing.value} → ${value}) and move it to the front.`,
        1,
        new Map([[existing.id, 'new']]),
        { key, old: existing.value, value },
        undefined,
        key,
      );
      return { model, frames: rec.frames(), code: LRU_CODE.put, evicted: null };
    }
    let entries = [...m.entries];
    let evicted: number | null = null;
    if (entries.length >= m.capacity) {
      const lru = entries[entries.length - 1];
      snap(
        m,
        `The cache is full (${entries.length} = capacity). The node just before TAIL, ${lru.key}:${lru.value}, was used least recently.`,
        2,
        new Map([[lru.id, 'removed']]),
        { size: entries.length, capacity: m.capacity, evict: lru.key },
        undefined,
        lru.key,
      );
      entries = entries.slice(0, -1);
      evicted = lru.key;
      snap(
        { ...m, entries },
        `Evict it: unlink the node and delete map[${lru.key}].`,
        3,
        new Map(),
        { evicted: lru.key },
      );
    }
    const node: LruEntry = { id: m.nextId, key, value };
    const model: LruModel = { ...m, entries: [node, ...entries], nextId: m.nextId + 1 };
    snap(
      model,
      `Create node ${key}:${value} at ${lruAddress(node.id)} and link it right after HEAD.`,
      4,
      new Map([[node.id, 'new']]),
      { key, value },
    );
    snap(
      model,
      `map[${key}] ← ${lruAddress(node.id)}. Size ${model.entries.length}/${m.capacity}${evicted !== null ? `, evicted ${evicted}` : ''}. Every step was O(1).`,
      5,
      new Map([[node.id, 'found']]),
      { size: model.entries.length, evicted },
      undefined,
      key,
    );
    return { model, frames: rec.frames(), code: LRU_CODE.put, evicted };
  }
}
