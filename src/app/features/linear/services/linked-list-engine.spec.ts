import { TestBed } from '@angular/core/testing';
import { ListModel, ListState } from '../models/linear';
import { LinkedListEngine } from './linked-list-engine';

const values = (m: ListModel) => m.items.map((i) => i.value);
/** Follows next edges from the head in a rendered state. */
const walk = (s: ListState, headId: number, limit = 20): (string | number)[] => {
  const out: (string | number)[] = [];
  let id: string | number | undefined = headId;
  while (id !== undefined && id !== 'null' && out.length < limit) {
    const node = s.nodes.find((n) => n.id === id);
    if (!node) break;
    out.push(node.label);
    id = s.edges.find((e) => e.from === id && !e.dashed)?.to;
    if (id === headId) break;
  }
  return out;
};

describe('LinkedListEngine', () => {
  let engine: LinkedListEngine;
  beforeEach(() => (engine = TestBed.inject(LinkedListEngine)));

  for (const mode of ['singly', 'doubly', 'circular'] as const) {
    it(`${mode}: insert / delete / reverse keep the chain consistent`, () => {
      let m = engine.create(mode, [1, 2, 3]);
      m = engine.insertHead(m, 0).model;
      m = engine.insertAt(m, 4, 4).model;
      m = engine.insertAt(m, 2, 9).model;
      expect(values(m)).toEqual([0, 1, 9, 2, 3, 4]);
      const del = engine.deleteAt(m, 2);
      expect(values(del.model)).toEqual([0, 1, 2, 3, 4]);
      const rev = engine.reverse(del.model);
      expect(values(rev.model)).toEqual([4, 3, 2, 1, 0]);
      const last = rev.frames.at(-1)!.state;
      expect(walk(last, rev.model.items[0].id)).toEqual(['4', '3', '2', '1', '0']);
      for (const r of [del, rev])
        for (const f of r.frames) expect(f.line!).toBeLessThan(r.code.length);
    });
  }

  it('circular lists link the tail back to the head', () => {
    const s = engine.render(engine.create('circular', [1, 2, 3]));
    expect(s.edges.some((e) => e.from === 2 && e.to === 0)).toBe(true);
    expect(s.nodes.some((n) => n.id === 'null')).toBe(false);
  });

  it('doubly lists draw prev links', () => {
    const s = engine.render(engine.create('doubly', [1, 2]));
    expect(s.edges.filter((e) => e.dashed).length).toBe(1);
  });

  it('searches and deletes by value', () => {
    const m = engine.create('singly', [5, 6, 7]);
    expect(
      engine
        .search(m, 7)
        .frames.at(-1)!
        .state.nodes.find((n) => n.id === 2)!.state,
    ).toBe('found');
    expect(engine.search(m, 8).frames.at(-1)!.vars?.['result']).toBe(-1);
    expect(values(engine.deleteValue(m, 6).model)).toEqual([5, 7]);
    expect(engine.deleteValue(m, 42).model).toBe(m);
  });

  it('rejects invalid indices', () => {
    const m = engine.create('singly', [1]);
    expect(engine.insertAt(m, 5, 1).model).toBe(m);
    expect(engine.deleteAt(engine.create('singly', []), 0).frames[0].note).toContain('empty');
  });
});
