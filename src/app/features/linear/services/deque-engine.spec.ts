import { TestBed } from '@angular/core/testing';
import { DequeEngine } from './deque-engine';

describe('DequeEngine', () => {
  let engine: DequeEngine;
  beforeEach(() => (engine = TestBed.inject(DequeEngine)));

  it('pushes and pops at both ends', () => {
    let m = engine.create([2, 3]);
    m = engine.run(m, 'pushFront', 1).model;
    m = engine.run(m, 'pushBack', 4).model;
    expect(m.items.map((i) => i.value)).toEqual([1, 2, 3, 4]);
    const back = engine.run(m, 'popBack');
    expect(back.frames.at(-1)!.vars?.['returned']).toBe(4);
    const front = engine.run(back.model, 'popFront');
    expect(front.model.items.map((i) => i.value)).toEqual([2, 3]);
    expect(engine.run(front.model, 'peekBack').frames.at(-1)!.vars?.['peek']).toBe(3);
    for (const f of front.frames) expect(f.line!).toBeLessThan(front.code.length);
  });

  it('handles overflow / underflow', () => {
    const full = engine.create(Array.from({ length: 10 }, (_, i) => i));
    expect(engine.run(full, 'pushBack', 1).model).toBe(full);
    expect(engine.run(engine.create([]), 'popFront').frames.at(-1)!.note).toContain('Underflow');
  });
});
