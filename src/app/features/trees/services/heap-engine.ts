import { Injectable } from '@angular/core';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { HeapItem, HeapKind, HeapModel, OpResult, TreeState } from '../models/tree';
import { bookend } from './binary-tree';

export const HEAP_CODE = {
  insert: [
    'insert(x): a.push(x); i ← n − 1',
    'while i > 0',
    '  p ← ⌊(i − 1) / 2⌋',
    '  if a[i] beats a[p]: swap(a[i], a[p]); i ← p',
    '  else: stop – heap property holds',
  ],
  extract: [
    'extract(): top ← a[0]',
    '  a[0] ← a[n − 1]; remove last slot',
    '  i ← 0',
    '  l ← 2i + 1; r ← 2i + 2',
    '  best ← winner of a[i], a[l], a[r]',
    '  if best = i: stop',
    '  swap(a[i], a[best]); i ← best; repeat',
    '  return top',
  ],
  build: [
    'buildHeap(a):',
    '  for i ← ⌊n / 2⌋ − 1 down to 0',
    '    siftDown(i)',
    'siftDown(i): l ← 2i + 1; r ← 2i + 2',
    '  best ← winner of a[i], a[l], a[r]',
    '  if best ≠ i: swap(a[i], a[best]); siftDown(best)',
  ],
};

export const HEAP_SEED = [42, 17, 63, 8, 29, 51, 4, 36, 12];
export const HEAP_MAX = 31;

type Result = OpResult<HeapModel>;
type Marks = Map<number, VisualState>; // keyed by array index

/** Binary heap (min or max) – array and tree views kept in sync. */
@Injectable({ providedIn: 'root' })
export class HeapEngine {
  seed(values: readonly number[] = HEAP_SEED, kind: HeapKind = 'min'): HeapModel {
    return this.buildRaw(values, kind).model;
  }

  view(m: HeapModel, marks: Marks = new Map(), pointers: CellPointer[] = []): TreeState {
    const a = m.items;
    const n = a.length;
    // wrap indices in objects: layoutTree treats a falsy root (index 0) as empty
    const at = (i: number) => (i < n ? { i } : null);
    const pos = layoutTree<{ i: number }>(
      at(0),
      ({ i }) => (2 * i + 1 < n ? [at(2 * i + 1), at(2 * i + 2)] : []),
      ({ i }) => i,
      { xGap: 52, yGap: 76 },
    );
    const nodes: GraphNodeDatum[] = a.map((it, i) => {
      const p = pos.get(i)!;
      return {
        id: it.id,
        x: p.x,
        y: p.y,
        label: String(it.value),
        badge: `[${i}]`,
        state: marks.get(i),
      };
    });
    nodes.sort((x, y) => Number(x.id) - Number(y.id));
    const edges: GraphEdgeDatum[] = [];
    for (let i = 1; i < n; i++) {
      const p = Math.floor((i - 1) / 2);
      const hot = marks.get(i) && marks.get(p) ? 'active' : undefined;
      edges.push({ id: `e${i}`, from: a[p].id, to: a[i].id, state: hot });
    }
    return {
      nodes,
      edges,
      rows: [
        {
          label: `array a[] (${m.kind}-heap)`,
          cells: a.map((it, i) => ({ id: it.id, value: it.value, state: marks.get(i) })),
          pointers,
        },
      ],
    };
  }

  insert(model: HeapModel, value: number): Result {
    const a = [...model.items];
    let nextId = model.nextId;
    const m = (): HeapModel => ({ items: [...a], kind: model.kind, nextId });
    const rec = new FrameRecorder<TreeState>();
    const snap = (
      note: string,
      line: number,
      marks: Marks,
      ptr: CellPointer[],
      vars: Record<string, VarValue>,
    ) => rec.add({ state: this.view(m(), marks, ptr), note, line, vars });
    const word = model.kind === 'min' ? 'smaller' : 'larger';

    a.push({ id: nextId++, value });
    let i = a.length - 1;
    snap(
      `Put ${value} in the first free slot, index ${i} (keeps the tree complete – no gaps).`,
      0,
      new Map([[i, 'new']]),
      [{ index: i, label: 'i' }],
      { x: value, i, n: a.length },
    );
    while (i > 0) {
      const p = Math.floor((i - 1) / 2);
      const beats = this.beats(model.kind, a[i].value, a[p].value);
      snap(
        `Parent of index ${i} is ⌊(${i} − 1) / 2⌋ = ${p}. Is ${a[i].value} ${word} than its parent ${a[p].value}? ${beats ? `Yes → a ${model.kind}-heap needs the ${word} value on top, so swap.` : 'No → the heap property holds, stop.'}`,
        beats ? 3 : 4,
        new Map<number, VisualState>([
          [i, 'compare'],
          [p, 'compare'],
        ]),
        [
          { index: i, label: 'i' },
          { index: p, label: 'parent', tone: 'pivot' },
        ],
        { i, p, 'a[i]': a[i].value, 'a[p]': a[p].value, swap: beats },
      );
      if (!beats) break;
      [a[i], a[p]] = [a[p], a[i]];
      snap(
        `Swapped – ${value} bubbles up to index ${p}.`,
        3,
        new Map<number, VisualState>([
          [p, 'swap'],
          [i, 'swap'],
        ]),
        [{ index: p, label: 'i' }],
        { i: p },
      );
      i = p;
    }
    if (i === 0)
      snap(
        `${value} reached the root – it is the new ${model.kind}imum.`,
        1,
        new Map([[0, 'found']]),
        [],
        { i },
      );
    return bookend(
      { frames: rec.frames(), model: m(), code: HEAP_CODE.insert, ok: true },
      `Goal: insert ${value} into a ${model.kind}-heap. Rule: every parent is ${word} than (or equal to) its children, so the ${model.kind}imum is always at the root a[0]. The tree is stored in an array: children of i are 2i+1 and 2i+2, parent is ⌊(i−1)/2⌋.`,
      `Inserted ${value}. It moved up at most one level per step: O(log n) swaps for ${a.length} elements.`,
    );
  }

  extract(model: HeapModel): Result {
    const a = [...model.items];
    const rec = new FrameRecorder<TreeState>();
    const m = (): HeapModel => ({ items: [...a], kind: model.kind, nextId: model.nextId });
    const snap = (
      note: string,
      line: number,
      marks: Marks,
      ptr: CellPointer[],
      vars: Record<string, VarValue>,
    ) => rec.add({ state: this.view(m(), marks, ptr), note, line, vars });
    if (!a.length) {
      snap('The heap is empty – nothing to extract.', 0, new Map(), [], {});
      return { frames: rec.frames(), model: m(), code: HEAP_CODE.extract, ok: false };
    }
    const top = a[0].value;
    snap(
      `The ${model.kind}imum is always at the root: a[0] = ${top}. Remove it.`,
      0,
      new Map([[0, 'removed']]),
      [{ index: 0, label: 'top' }],
      { top },
    );
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      snap(
        `Move the last element ${last.value} into the root so the tree stays complete. It is probably in the wrong place – sift it down.`,
        1,
        new Map([[0, 'new']]),
        [{ index: 0, label: 'i' }],
        { top, moved: last.value },
      );
      this.siftDown(a, 0, a.length, model.kind, snap, 3);
    }
    snap(`Return ${top}.`, 7, new Map(), [], { top });
    return bookend(
      { frames: rec.frames(), model: m(), code: HEAP_CODE.extract, ok: true },
      `Goal: remove the ${model.kind}imum (the root). We cannot leave a hole at the top, so the last element takes its place and sinks down until the heap property is restored.`,
      `Extracted ${top}. Sifting down costs one comparison pair per level – O(log n).`,
    );
  }

  build(values: readonly number[], kind: HeapKind): Result {
    const r = this.buildRaw(values, kind);
    return bookend(
      r,
      `Goal: turn the array [${values.join(', ')}] into a ${kind}-heap in place. Leaves are already tiny heaps, so we sift down every internal node from the last one (index ⌊n/2⌋ − 1 = ${Math.floor(values.length / 2) - 1}) back to the root.`,
      `Heap built. Surprisingly this bottom-up method is O(n), faster than n separate inserts (O(n log n)).`,
    );
  }

  private buildRaw(values: readonly number[], kind: HeapKind): Result {
    const a: HeapItem[] = values.map((value, id) => ({ id: id + 1, value }));
    const rec = new FrameRecorder<TreeState>();
    const m = (): HeapModel => ({ items: [...a], kind, nextId: values.length + 1 });
    const snap = (
      note: string,
      line: number,
      marks: Marks,
      ptr: CellPointer[],
      vars: Record<string, VarValue>,
    ) => rec.add({ state: this.view(m(), marks, ptr), note, line, vars });
    snap(`Start from the raw array as a complete binary tree.`, 0, new Map(), [], { n: a.length });
    for (let i = Math.floor(a.length / 2) - 1; i >= 0; i--) {
      snap(
        `Sift down index ${i} (value ${a[i].value}).`,
        2,
        new Map([[i, 'active']]),
        [{ index: i, label: 'i' }],
        { i },
      );
      this.siftDown(a, i, a.length, kind, snap, 2);
    }
    snap(
      `Every parent now beats its children – it is a valid ${kind}-heap.`,
      1,
      new Map([[0, 'found']]),
      [],
      {},
    );
    return { frames: rec.frames(), model: m(), code: HEAP_CODE.build, ok: true };
  }

  private siftDown(
    a: HeapItem[],
    start: number,
    n: number,
    kind: HeapKind,
    snap: (
      note: string,
      line: number,
      marks: Marks,
      ptr: CellPointer[],
      vars: Record<string, VarValue>,
    ) => void,
    base: number,
  ): void {
    let i = start;
    for (;;) {
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      let best = i;
      if (l < n && this.beats(kind, a[l].value, a[best].value)) best = l;
      if (r < n && this.beats(kind, a[r].value, a[best].value)) best = r;
      if (l >= n) break;
      const marks: Marks = new Map<number, VisualState>([
        [i, 'active'],
        [l, 'compare'],
      ]);
      if (r < n) marks.set(r, 'compare');
      snap(
        `Children of ${i} are 2·${i}+1 = ${l}${r < n ? ` and 2·${i}+2 = ${r}` : ''}. Compare ${a[i].value} with ${a[l].value}${r < n ? ` and ${a[r].value}` : ''}: the ${kind === 'min' ? 'smallest' : 'largest'} is ${a[best].value}.`,
        base + 1,
        marks,
        [
          { index: i, label: 'i' },
          { index: l, label: 'l', tone: 'compare' },
          ...(r < n ? [{ index: r, label: 'r', tone: 'compare' as VisualState }] : []),
        ],
        { i, l, r: r < n ? r : '–', best },
      );
      if (best === i) {
        snap(
          `${a[i].value} already beats its children – stop here.`,
          base + 2,
          new Map([[i, 'found']]),
          [{ index: i, label: 'i' }],
          { i, best },
        );
        break;
      }
      [a[i], a[best]] = [a[best], a[i]];
      snap(
        `Swap ${a[best].value} down and ${a[i].value} up; continue from index ${best}.`,
        base + 3,
        new Map<number, VisualState>([
          [i, 'swap'],
          [best, 'swap'],
        ]),
        [{ index: best, label: 'i' }],
        { i: best },
      );
      i = best;
    }
  }

  private beats(kind: HeapKind, x: number, y: number): boolean {
    return kind === 'min' ? x < y : x > y;
  }
}
