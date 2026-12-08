import { TestBed } from '@angular/core/testing';
import { QueueModel } from '../models/linear';
import { QueueEngine } from './queue-engine';

const order = (m: QueueModel): (number | string)[] => {
  const out: (number | string)[] = [];
  for (let k = 0; k < m.count; k++) out.push(m.slots[(m.front + k) % m.slots.length]!.value);
  return out;
};

describe('QueueEngine', () => {
  let engine: QueueEngine;
  beforeEach(() => (engine = TestBed.inject(QueueEngine)));

  it('is FIFO in both modes', () => {
    for (const mode of ['linear', 'circular'] as const) {
      let m = engine.create(mode, [1, 2]);
      m = engine.enqueue(m, 3).model;
      const r = engine.dequeue(m);
      expect(r.frames.at(-1)!.vars?.['returned']).toBe(1);
      expect(order(r.model)).toEqual([2, 3]);
    }
  });

  it('circular queue wraps around with modulo', () => {
    let m = engine.create('circular', [1, 2, 3, 4, 5, 6, 7, 8]);
    expect(engine.isFull(m)).toBe(true);
    m = engine.dequeue(m).model;
    const r = engine.enqueue(m, 9);
    expect(r.model.rear).toBe(0);
    expect(r.frames.some((f) => f.note.includes('wraps'))).toBe(true);
    expect(order(r.model)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('linear queue overflows despite free front slots', () => {
    let m = engine.create('linear', [1, 2, 3, 4, 5, 6, 7, 8]);
    m = engine.dequeue(m).model;
    const r = engine.enqueue(m, 9);
    expect(r.model).toBe(m);
    expect(r.frames.at(-1)!.note).toContain('circular');
  });

  it('underflows and peeks', () => {
    const empty = engine.create('circular', []);
    expect(engine.dequeue(empty).frames.at(-1)!.note).toContain('Underflow');
    expect(engine.peek(engine.create('linear', [7, 8])).frames.at(-1)!.vars?.['peek']).toBe(7);
  });
});
