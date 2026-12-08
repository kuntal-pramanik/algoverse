import { TestBed } from '@angular/core/testing';
import { StackEngine } from './stack-engine';

describe('StackEngine', () => {
  let engine: StackEngine;
  beforeEach(() => (engine = TestBed.inject(StackEngine)));

  it('pushes and pops in LIFO order', () => {
    let m = engine.create([1, 2]);
    m = engine.push(m, 3).model;
    expect(m.items.map((i) => i.value)).toEqual([1, 2, 3]);
    const r = engine.pop(m);
    expect(r.frames.at(-1)!.vars?.['returned']).toBe(3);
    expect(r.model.items.map((i) => i.value)).toEqual([1, 2]);
    for (const f of r.frames) expect(f.line!).toBeLessThan(r.code.length);
  });

  it('reports overflow and underflow', () => {
    const full = engine.create([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(engine.push(full, 9).model).toBe(full);
    expect(engine.push(full, 9).frames.at(-1)!.note).toContain('overflow');
    expect(engine.pop(engine.create([])).frames.at(-1)!.note).toContain('underflow');
  });

  it('peeks and clears', () => {
    const m = engine.create([4, 5]);
    expect(engine.peek(m).frames.at(-1)!.vars?.['peek']).toBe(5);
    expect(engine.clear(m).model.items).toEqual([]);
  });

  it('checks balanced brackets', () => {
    const m = engine.create([1]);
    expect(engine.balanced(m, '{[()]}').frames.at(-1)!.vars?.['balanced']).toBe(true);
    expect(engine.balanced(m, '([)]').frames.at(-1)!.vars?.['balanced']).toBe(false);
    expect(engine.balanced(m, '((').frames.at(-1)!.vars?.['balanced']).toBe(false);
    expect(engine.balanced(m, ')').frames.at(-1)!.vars?.['balanced']).toBe(false);
    expect(engine.balanced(m, '([]').model).toBe(m);
  });
});
