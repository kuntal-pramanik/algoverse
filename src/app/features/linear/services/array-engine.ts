import { Injectable } from '@angular/core';
import { Frame, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { ArrayModel, CellsState, Item, OpResult } from '../models/linear';

type Vars = Record<string, VarValue>;
type Slot = Item | 'hole';

export const ARRAY_CAPACITY = 12;
const BASE = 0x1000;
const WORD = 4;

export const ARRAY_CODE = {
  access: ['address ← base + i × elementSize', 'return memory[address]   ▸ O(1)'],
  search: ['for i ← 0 to n − 1', '  if a[i] = value: return i', 'return −1'],
  insert: [
    'if n = capacity: error "array is full"',
    'for k ← n − 1 down to i',
    '  a[k + 1] ← a[k]        ▸ shift right',
    'a[i] ← value; n ← n + 1',
  ],
  delete: [
    'if i ≥ n: error "index out of range"',
    'removed ← a[i]',
    'for k ← i to n − 2',
    '  a[k] ← a[k + 1]        ▸ shift left',
    'n ← n − 1',
  ],
  update: ['if i ≥ n: error', 'a[i] ← value   ▸ O(1)'],
  reverse: ['l ← 0; r ← n − 1', 'while l < r', '  swap(a[l], a[r])', '  l ← l + 1; r ← r − 1'],
} as const;

const hex = (n: number) => '0x' + n.toString(16).toUpperCase();

class ArrayTracer {
  readonly frames: Frame<CellsState>[] = [];
  constructor(public slots: Slot[]) {}

  snap(
    note: string,
    line: number,
    marks: [number, VisualState][] = [],
    pointers: CellPointer[] = [],
    vars: Vars = {},
  ): void {
    const m = new Map(marks);
    const cells: CellDatum[] = this.slots.map((s, i) =>
      s === 'hole'
        ? { id: 'hole', value: '', empty: true, state: m.get(i) ?? 'muted' }
        : { id: s.id, value: s.value, state: m.get(i) ?? 'default' },
    );
    const n = this.slots.filter((s) => s !== 'hole').length;
    this.frames.push({ state: { cells, pointers }, note, line, vars: { ...vars, n } });
  }
}

/** Frame generators for array operations. */
@Injectable({ providedIn: 'root' })
export class ArrayEngine {
  create(values: readonly number[], capacity = ARRAY_CAPACITY): ArrayModel {
    const items = values.slice(0, capacity).map((value, id) => ({ id, value }));
    return { items, nextId: items.length, capacity };
  }

  access(model: ArrayModel, i: number): OpResult<ArrayModel, CellsState> {
    const code = ARRAY_CODE.access;
    const t = new ArrayTracer([...model.items]);
    if (!this.inRange(model, i))
      return this.error(
        t,
        model,
        code,
        `Index ${i} is outside 0..${model.items.length - 1}, so there is no element to read.`,
      );
    const addr = BASE + i * WORD;
    t.snap(
      `Goal: read a[${i}]. Arrays store elements side by side in memory, so the position can be computed directly – no scanning needed.`,
      0,
      [],
      [],
      { i, base: hex(BASE), elementSize: WORD },
    );
    t.snap(
      `address = ${hex(BASE)} + ${i} × ${WORD} = ${hex(addr)}. One multiplication and one addition → O(1).`,
      0,
      [[i, 'active']],
      [{ index: i, label: 'i' }],
      { i, address: hex(addr) },
    );
    t.snap(
      `Read memory[${hex(addr)}] → a[${i}] = ${model.items[i].value}. That is why arrays have constant-time random access.`,
      1,
      [[i, 'found']],
      [{ index: i, label: 'i' }],
      { i, 'a[i]': model.items[i].value },
    );
    return { model, frames: t.frames, code };
  }

  search(model: ArrayModel, value: number): OpResult<ArrayModel, CellsState> {
    const code = ARRAY_CODE.search;
    const t = new ArrayTracer([...model.items]);
    t.snap(
      `Goal: find ${value}. Values are not ordered, so we have to check elements one by one from the left.`,
      0,
      [],
      [],
      { target: value },
    );
    const marks: [number, VisualState][] = [];
    for (let i = 0; i < model.items.length; i++) {
      const v = model.items[i].value;
      t.snap(
        `Compare a[${i}] = ${v} with ${value}: ${v === value ? 'equal!' : 'not equal, move on.'}`,
        1,
        [...marks, [i, 'compare']],
        [{ index: i, label: 'i' }],
        { i, 'a[i]': v, target: value, comparisons: i + 1 },
      );
      if (v === value) {
        t.snap(
          `Found ${value} at index ${i} after ${i + 1} comparison${i ? 's' : ''}.`,
          1,
          [...marks, [i, 'found']],
          [{ index: i, label: 'i' }],
          { result: i, comparisons: i + 1 },
        );
        return { model, frames: t.frames, code };
      }
      marks.push([i, 'visited']);
    }
    t.snap(
      `Checked all ${model.items.length} elements – ${value} is not here, return −1. Worst case is O(n).`,
      2,
      marks,
      [],
      { result: -1, comparisons: model.items.length },
    );
    return { model, frames: t.frames, code };
  }

  insert(model: ArrayModel, i: number, value: number): OpResult<ArrayModel, CellsState> {
    const code = ARRAY_CODE.insert;
    const n = model.items.length;
    const t = new ArrayTracer([...model.items]);
    if (n >= model.capacity)
      return this.error(
        t,
        model,
        code,
        `The array is full (${n}/${model.capacity}). A fixed-size array cannot grow – a dynamic array would allocate a bigger block and copy.`,
        0,
      );
    if (i < 0 || i > n)
      return this.error(t, model, code, `Insert index must be between 0 and ${n}.`, 0);
    t.snap(
      `Goal: insert ${value} at index ${i}. Elements are contiguous, so everything from index ${i} onwards must move one slot right to open a gap.`,
      0,
      [],
      [],
      { i, value, capacity: model.capacity },
    );
    t.slots.push('hole');
    t.snap(
      `There is a free slot at the end (index ${n}). We will shift ${n - i} element${n - i === 1 ? '' : 's'} into it, starting from the back so nothing is overwritten.`,
      1,
      [[n, 'active']],
      [{ index: i, label: 'i', tone: 'pivot' }],
      { i, k: n - 1, shifts: 0 },
    );
    let shifts = 0;
    for (let k = n - 1; k >= i; k--) {
      [t.slots[k], t.slots[k + 1]] = [t.slots[k + 1], t.slots[k]];
      shifts++;
      t.snap(
        `a[${k + 1}] ← a[${k}]: move ${(t.slots[k + 1] as Item).value} one slot right.`,
        2,
        [[k + 1, 'swap']],
        [
          { index: k, label: 'k' },
          { index: i, label: 'i', tone: 'pivot' },
        ],
        { i, k, shifts },
      );
    }
    const item = { id: model.nextId, value };
    t.slots[i] = item;
    t.snap(
      `The gap is at index ${i} now – write ${value} there. Total: ${shifts} shift${shifts === 1 ? '' : 's'}, which is why insertion is O(n).`,
      3,
      [[i, 'new']],
      [{ index: i, label: 'i', tone: 'new' }],
      { i, shifts, n: n + 1 },
    );
    const items = [...model.items.slice(0, i), item, ...model.items.slice(i)];
    return { model: { ...model, items, nextId: model.nextId + 1 }, frames: t.frames, code };
  }

  delete(model: ArrayModel, i: number): OpResult<ArrayModel, CellsState> {
    const code = ARRAY_CODE.delete;
    const n = model.items.length;
    const t = new ArrayTracer([...model.items]);
    if (!this.inRange(model, i))
      return this.error(
        t,
        model,
        code,
        n ? `Index ${i} is outside 0..${n - 1}.` : 'The array is empty – nothing to delete.',
        0,
      );
    const removed = model.items[i];
    t.snap(
      `Goal: delete a[${i}] = ${removed.value}. Removing leaves a hole, and arrays may not have holes – the elements to its right must shift left.`,
      0,
      [],
      [],
      { i },
    );
    t.snap(
      `Remember the removed value ${removed.value}.`,
      1,
      [[i, 'removed']],
      [{ index: i, label: 'i', tone: 'removed' }],
      { i, removed: removed.value },
    );
    t.slots[i] = 'hole';
    t.snap(
      `Slot ${i} is now empty.`,
      1,
      [[i, 'removed']],
      [{ index: i, label: 'i', tone: 'removed' }],
      { i, removed: removed.value },
    );
    let shifts = 0;
    for (let k = i; k <= n - 2; k++) {
      [t.slots[k], t.slots[k + 1]] = [t.slots[k + 1], t.slots[k]];
      shifts++;
      t.snap(
        `a[${k}] ← a[${k + 1}]: move ${(t.slots[k] as Item).value} one slot left to close the gap.`,
        3,
        [[k, 'swap']],
        [{ index: k, label: 'k' }],
        { i, k, shifts },
      );
    }
    t.slots.pop();
    t.snap(
      `Size shrinks to ${n - 1}. Deleted ${removed.value} with ${shifts} shift${shifts === 1 ? '' : 's'} → O(n).`,
      4,
      [],
      [],
      { removed: removed.value, shifts },
    );
    return {
      model: { ...model, items: model.items.filter((_, k) => k !== i) },
      frames: t.frames,
      code,
    };
  }

  update(model: ArrayModel, i: number, value: number): OpResult<ArrayModel, CellsState> {
    const code = ARRAY_CODE.update;
    const t = new ArrayTracer([...model.items]);
    if (!this.inRange(model, i))
      return this.error(t, model, code, `Index ${i} is outside 0..${model.items.length - 1}.`, 0);
    const old = model.items[i].value;
    t.snap(
      `Goal: overwrite a[${i}]. Like reading, writing jumps straight to the address ${hex(BASE + i * WORD)} – no shifting.`,
      0,
      [[i, 'active']],
      [{ index: i, label: 'i' }],
      { i, old },
    );
    const items = model.items.map((it, k) => (k === i ? { ...it, value } : it));
    t.slots = [...items];
    t.snap(
      `a[${i}]: ${old} → ${value}. Done in O(1).`,
      1,
      [[i, 'new']],
      [{ index: i, label: 'i' }],
      { i, old, value },
    );
    return { model: { ...model, items }, frames: t.frames, code };
  }

  reverse(model: ArrayModel): OpResult<ArrayModel, CellsState> {
    const code = ARRAY_CODE.reverse;
    const t = new ArrayTracer([...model.items]);
    const n = model.items.length;
    t.snap(
      `Goal: reverse in place. Two pointers start at both ends and swap their elements while walking toward each other.`,
      0,
      [],
      n
        ? [
            { index: 0, label: 'l' },
            { index: n - 1, label: 'r', tone: 'pivot' },
          ]
        : [],
      { l: 0, r: n - 1 },
    );
    let l = 0;
    let r = n - 1;
    let swaps = 0;
    const done: [number, VisualState][] = [];
    while (l < r) {
      t.snap(
        `l = ${l} < r = ${r}, so swap ${(t.slots[l] as Item).value} and ${(t.slots[r] as Item).value}.`,
        1,
        [...done, [l, 'compare'], [r, 'compare']],
        [
          { index: l, label: 'l' },
          { index: r, label: 'r', tone: 'pivot' },
        ],
        { l, r, swaps },
      );
      [t.slots[l], t.slots[r]] = [t.slots[r], t.slots[l]];
      swaps++;
      done.push([l, 'sorted'], [r, 'sorted']);
      t.snap(
        `Swapped. Both ends are final – move the pointers inward.`,
        2,
        [...done.slice(0, -2), [l, 'swap'], [r, 'swap']],
        [
          { index: l, label: 'l' },
          { index: r, label: 'r', tone: 'pivot' },
        ],
        { l, r, swaps },
      );
      l++;
      r--;
    }
    t.snap(
      `Pointers met (l ≥ r) – reversed with ${swaps} swaps (⌊n/2⌋), O(n) time and O(1) extra space.`,
      3,
      done,
      [],
      { l, r, swaps },
    );
    return { model: { ...model, items: [...model.items].reverse() }, frames: t.frames, code };
  }

  private inRange(model: ArrayModel, i: number): boolean {
    return Number.isInteger(i) && i >= 0 && i < model.items.length;
  }

  private error(
    t: ArrayTracer,
    model: ArrayModel,
    code: readonly string[],
    note: string,
    line = 0,
  ): OpResult<ArrayModel, CellsState> {
    t.snap(`⚠ ${note}`, line, [], [], { error: true });
    return { model, frames: t.frames, code };
  }
}
