import { Injectable } from '@angular/core';
import { Frame, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { CellsState, DequeModel, Item, OpResult } from '../models/linear';

type Vars = Record<string, VarValue>;
export type DequeOp = 'pushFront' | 'pushBack' | 'popFront' | 'popBack' | 'peekFront' | 'peekBack';
export const DEQUE_CAPACITY = 10;

export const DEQUE_CODE: Record<DequeOp, readonly string[]> = {
  pushFront: [
    'if size = capacity: error "overflow"',
    'front ← (front − 1 + capacity) mod capacity',
    'deque[front] ← value; size ← size + 1',
  ],
  pushBack: [
    'if size = capacity: error "overflow"',
    'back ← (front + size) mod capacity',
    'deque[back] ← value; size ← size + 1',
  ],
  popFront: [
    'if size = 0: error "underflow"',
    'value ← deque[front]',
    'front ← (front + 1) mod capacity; size ← size − 1',
    'return value',
  ],
  popBack: [
    'if size = 0: error "underflow"',
    'value ← deque[(front + size − 1) mod capacity]',
    'size ← size − 1',
    'return value',
  ],
  peekFront: ['if size = 0: error "empty"', 'return deque[front]'],
  peekBack: ['if size = 0: error "empty"', 'return deque[(front + size − 1) mod capacity]'],
};

/** Frame generators for a double-ended queue (shown in logical order). */
@Injectable({ providedIn: 'root' })
export class DequeEngine {
  create(values: readonly number[], capacity = DEQUE_CAPACITY): DequeModel {
    const items = values.slice(0, capacity).map((value, id) => ({ id, value }));
    return { items, nextId: items.length, capacity };
  }

  render(items: readonly Item[], marks: [number, VisualState][] = []): CellsState {
    const m = new Map(marks);
    const pointers: CellPointer[] = items.length
      ? [
          { index: 0, label: 'front', tone: 'active' },
          { index: items.length - 1, label: 'back', tone: 'pivot', above: items.length === 1 },
        ]
      : [];
    return {
      cells: items.map((it, i) => ({ id: it.id, value: it.value, state: m.get(i) ?? 'default' })),
      pointers,
    };
  }

  run(model: DequeModel, op: DequeOp, value = 0): OpResult<DequeModel, CellsState> {
    const code = DEQUE_CODE[op];
    const f: Frame<CellsState>[] = [];
    const n = model.items.length;
    const snap = (
      items: readonly Item[],
      note: string,
      line: number,
      marks: [number, VisualState][] = [],
      vars: Vars = {},
    ) =>
      f.push({
        state: this.render(items, marks),
        note,
        line,
        vars: { size: items.length, capacity: model.capacity, ...vars },
      });
    const front = op.endsWith('Front');
    const end = front ? 'front' : 'back';
    const done = (m: DequeModel) => ({ model: m, frames: f, code });

    if (op === 'pushFront' || op === 'pushBack') {
      snap(
        model.items,
        `Goal: add ${value} at the ${end}. A deque (double-ended queue) allows O(1) adds and removes at both ends.`,
        0,
        [],
        { value },
      );
      if (n >= model.capacity) {
        snap(model.items, `⚠ Overflow: size ${n} = capacity ${model.capacity}.`, 0, [], {
          error: true,
        });
        return done(model);
      }
      const item = { id: model.nextId, value };
      const items = front ? [item, ...model.items] : [...model.items, item];
      snap(
        model.items,
        front
          ? 'Step the front index one slot back (wrapping with mod, like a circular buffer).'
          : 'The back slot is at (front + size) mod capacity.',
        1,
        [[front ? 0 : n - 1, 'active']],
      );
      snap(
        items,
        `Store ${value} at the ${end}. ${front ? 'Existing elements keep their slots – only the index moved.' : ''} Size = ${items.length}.`,
        2,
        [[front ? 0 : items.length - 1, 'new']],
      );
      return done({ ...model, items, nextId: model.nextId + 1 });
    }

    if (op === 'popFront' || op === 'popBack') {
      snap(model.items, `Goal: remove the element at the ${end}.`, 0);
      if (!n) {
        snap(model.items, '⚠ Underflow: the deque is empty.', 0, [], { error: true });
        return done(model);
      }
      const idx = front ? 0 : n - 1;
      const v = model.items[idx].value;
      snap(model.items, `Read the ${end} element: ${v}.`, 1, [[idx, 'removed']], { value: v });
      const items = front ? model.items.slice(1) : model.items.slice(0, -1);
      snap(
        items,
        `Removed ${v}. ${front ? 'front moves forward one slot' : 'size shrinks'} – O(1), no shifting.`,
        front ? 2 : 2,
        [],
        { returned: v },
      );
      snap(items, `Returned ${v}; ${items.length} element(s) left.`, 3, [], { returned: v });
      return done({ ...model, items });
    }

    snap(model.items, `Goal: look at the ${end} element without removing it.`, 0);
    if (!n) {
      snap(model.items, '⚠ The deque is empty.', 0, [], { error: true });
      return done(model);
    }
    const idx = front ? 0 : n - 1;
    snap(model.items, `The ${end} element is ${model.items[idx].value}.`, 1, [[idx, 'found']], {
      peek: model.items[idx].value,
    });
    return done(model);
  }
}
