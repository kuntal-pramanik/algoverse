import { TestBed } from '@angular/core/testing';
import { ArrayEngine } from './array-engine';

describe('ArrayEngine', () => {
  let engine: ArrayEngine;
  const values = (m: { items: readonly { value: number | string }[] }) =>
    m.items.map((i) => i.value);

  beforeEach(() => (engine = TestBed.inject(ArrayEngine)));

  it('inserts with shifting and keeps ids unique', () => {
    const m = engine.create([1, 2, 3, 4]);
    const r = engine.insert(m, 1, 9);
    expect(values(r.model)).toEqual([1, 9, 2, 3, 4]);
    const last = r.frames.at(-1)!;
    expect(last.state.cells.map((c) => c.value)).toEqual([1, 9, 2, 3, 4]);
    for (const f of r.frames) {
      expect(new Set(f.state.cells.map((c) => c.id)).size).toBe(f.state.cells.length);
      expect(f.line!).toBeLessThan(r.code.length);
    }
  });

  it('deletes, updates, reverses, accesses and searches', () => {
    const m = engine.create([5, 6, 7, 8]);
    expect(values(engine.delete(m, 0).model)).toEqual([6, 7, 8]);
    expect(
      engine
        .delete(m, 2)
        .frames.at(-1)!
        .state.cells.map((c) => c.value),
    ).toEqual([5, 6, 8]);
    expect(values(engine.update(m, 3, 1).model)).toEqual([5, 6, 7, 1]);
    expect(values(engine.reverse(m).model)).toEqual([8, 7, 6, 5]);
    expect(
      engine
        .reverse(m)
        .frames.at(-1)!
        .state.cells.map((c) => c.value),
    ).toEqual([8, 7, 6, 5]);
    expect(engine.access(m, 2).frames.at(-1)!.state.cells[2].state).toBe('found');
    expect(engine.search(m, 7).frames.at(-1)!.vars?.['result']).toBe(2);
    expect(engine.search(m, 99).frames.at(-1)!.vars?.['result']).toBe(-1);
  });

  it('reports errors without changing the model', () => {
    const full = engine.create(Array.from({ length: 12 }, (_, i) => i));
    const r = engine.insert(full, 0, 1);
    expect(r.model).toBe(full);
    expect(r.frames[0].note).toContain('full');
    expect(engine.delete(engine.create([]), 0).frames[0].note).toContain('empty');
  });
});
