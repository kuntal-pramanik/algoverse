import { Injectable } from '@angular/core';
import { Frame, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { Item, OpResult, QueueMode, QueueModel, QueueState } from '../models/linear';

type Vars = Record<string, VarValue>;
export const QUEUE_CAPACITY = 8;

export const QUEUE_CODE = {
  linear: {
    enqueue: ['if rear = capacity − 1: error "overflow"', 'rear ← rear + 1', 'queue[rear] ← value'],
    dequeue: [
      'if front > rear: error "underflow"',
      'value ← queue[front]',
      'front ← front + 1',
      'return value',
    ],
    peek: ['if front > rear: error "empty"', 'return queue[front]'],
  },
  circular: {
    enqueue: [
      'if count = capacity: error "overflow"',
      'rear ← (rear + 1) mod capacity',
      'queue[rear] ← value; count ← count + 1',
    ],
    dequeue: [
      'if count = 0: error "underflow"',
      'value ← queue[front]',
      'front ← (front + 1) mod capacity; count ← count − 1',
      'return value',
    ],
    peek: ['if count = 0: error "empty"', 'return queue[front]'],
  },
} as const;

/** Frame generators for linear (naive) and circular (ring buffer) queues. */
@Injectable({ providedIn: 'root' })
export class QueueEngine {
  create(mode: QueueMode, values: readonly number[], capacity = QUEUE_CAPACITY): QueueModel {
    const vals = values.slice(0, capacity);
    const slots: (Item | null)[] = Array.from({ length: capacity }, (_, i) =>
      i < vals.length ? { id: i, value: vals[i] } : null,
    );
    return {
      mode,
      slots,
      front: 0,
      rear: mode === 'linear' ? vals.length - 1 : (vals.length - 1 + capacity) % capacity,
      count: vals.length,
      nextId: vals.length,
    };
  }

  render(m: QueueModel, marks: [number, VisualState][] = []): QueueState {
    const mm = new Map(marks);
    const slots: CellDatum[] = m.slots.map((s, i) =>
      s
        ? { id: `s${i}`, value: s.value, state: mm.get(i) ?? 'default' }
        : { id: `s${i}`, value: '', empty: true, state: mm.get(i) ?? 'default' },
    );
    return { mode: m.mode, slots, front: m.front, rear: m.rear, count: m.count };
  }

  isFull(m: QueueModel): boolean {
    return m.mode === 'linear' ? m.rear === m.slots.length - 1 : m.count === m.slots.length;
  }

  isEmpty(m: QueueModel): boolean {
    return m.count === 0;
  }

  enqueue(m: QueueModel, value: number): OpResult<QueueModel, QueueState> {
    const cap = m.slots.length;
    const code = QUEUE_CODE[m.mode].enqueue;
    const f: Frame<QueueState>[] = [];
    const snap = (
      model: QueueModel,
      note: string,
      line: number,
      marks: [number, VisualState][] = [],
      vars: Vars = {},
    ) =>
      f.push({
        state: this.render(model, marks),
        note,
        line,
        vars: { front: model.front, rear: model.rear, count: model.count, capacity: cap, ...vars },
      });
    snap(
      m,
      `Goal: enqueue ${value}. A queue is first-in-first-out: new elements join at the rear, like people joining a line.`,
      0,
    );
    if (this.isFull(m)) {
      const wasted = m.mode === 'linear' ? m.front : 0;
      snap(
        m,
        m.mode === 'linear' && wasted > 0
          ? `⚠ Overflow: rear = ${m.rear} is the last index, even though ${wasted} slot(s) at the front are free. That waste is exactly why circular queues exist!`
          : `⚠ Overflow: the queue is full (${m.count}/${cap}).`,
        0,
        [],
        { error: true },
      );
      return { model: m, frames: f, code };
    }
    const rear = m.mode === 'linear' ? m.rear + 1 : (m.rear + 1) % cap;
    const calc =
      m.mode === 'linear' ? `${m.rear} + 1 = ${rear}` : `(${m.rear} + 1) mod ${cap} = ${rear}`;
    const moved: QueueModel = { ...m, rear };
    snap(
      moved,
      m.mode === 'circular' && rear < m.rear
        ? `rear ← ${calc}. The modulo wraps rear back to index 0 – the ring reuses freed slots.`
        : `rear ← ${calc}.`,
      1,
      [[rear, 'active']],
      { rear: calc },
    );
    const slots = [...m.slots];
    slots[rear] = { id: m.nextId, value };
    const next: QueueModel = { ...m, slots, rear, count: m.count + 1, nextId: m.nextId + 1 };
    snap(next, `Store ${value} in queue[${rear}]. Size is now ${next.count}. O(1).`, 2, [
      [rear, 'new'],
    ]);
    return { model: next, frames: f, code };
  }

  dequeue(m: QueueModel): OpResult<QueueModel, QueueState> {
    const cap = m.slots.length;
    const code = QUEUE_CODE[m.mode].dequeue;
    const f: Frame<QueueState>[] = [];
    const snap = (
      model: QueueModel,
      note: string,
      line: number,
      marks: [number, VisualState][] = [],
      vars: Vars = {},
    ) =>
      f.push({
        state: this.render(model, marks),
        note,
        line,
        vars: { front: model.front, rear: model.rear, count: model.count, capacity: cap, ...vars },
      });
    snap(m, 'Goal: dequeue. The element that has waited longest (at front) leaves first.', 0);
    if (this.isEmpty(m)) {
      snap(
        m,
        `⚠ Underflow: the queue is empty${m.mode === 'linear' ? ` (front = ${m.front} > rear = ${m.rear})` : ' (count = 0)'}.`,
        0,
        [],
        { error: true },
      );
      return { model: m, frames: f, code };
    }
    const value = m.slots[m.front]!.value;
    snap(m, `Read queue[${m.front}] = ${value}.`, 1, [[m.front, 'active']], { value });
    const slots = [...m.slots];
    slots[m.front] = null;
    const front = m.mode === 'linear' ? m.front + 1 : (m.front + 1) % cap;
    const calc =
      m.mode === 'linear' ? `${m.front} + 1 = ${front}` : `(${m.front} + 1) mod ${cap} = ${front}`;
    const next: QueueModel = { ...m, slots, front, count: m.count - 1 };
    snap(
      next,
      `front ← ${calc}. ${m.mode === 'linear' ? 'The freed slot behind front can never be used again in a linear queue.' : 'The freed slot will be reused when rear wraps around.'}`,
      2,
      [[m.front, 'removed']],
      { front: calc },
    );
    snap(
      next,
      `Returned ${value}. ${next.count} element(s) remain. O(1) – nothing had to shift.`,
      3,
      [],
      { returned: value },
    );
    return { model: next, frames: f, code };
  }

  peek(m: QueueModel): OpResult<QueueModel, QueueState> {
    const code = QUEUE_CODE[m.mode].peek;
    const frames: Frame<QueueState>[] = [
      {
        state: this.render(m),
        note: 'Goal: look at the front element without removing it.',
        line: 0,
        vars: { front: m.front, count: m.count },
      },
    ];
    if (this.isEmpty(m))
      frames.push({
        state: this.render(m),
        note: '⚠ The queue is empty.',
        line: 0,
        vars: { error: true },
      });
    else
      frames.push({
        state: this.render(m, [[m.front, 'found']]),
        note: `queue[${m.front}] = ${m.slots[m.front]!.value} is next in line.`,
        line: 1,
        vars: { front: m.front, peek: m.slots[m.front]!.value },
      });
    return { model: m, frames, code };
  }
}
