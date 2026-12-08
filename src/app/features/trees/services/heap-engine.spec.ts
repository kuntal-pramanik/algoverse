import { TestBed } from '@angular/core/testing';
import { HeapKind, HeapModel } from '../models/tree';
import { HEAP_CODE, HeapEngine } from './heap-engine';
import { expectValidFrames } from './tree-invariants.spec-helpers';

function isHeap(m: HeapModel): boolean {
  const a = m.items.map((x) => x.value);
  return a.every(
    (v, i) =>
      i === 0 ||
      (m.kind === 'min' ? a[Math.floor((i - 1) / 2)] <= v : a[Math.floor((i - 1) / 2)] >= v),
  );
}

describe('HeapEngine', () => {
  let engine: HeapEngine;
  beforeEach(() => (engine = TestBed.inject(HeapEngine)));

  for (const kind of ['min', 'max'] as HeapKind[]) {
    it(`${kind}: build, insert and extract keep the heap property`, () => {
      const built = engine.build([9, 4, 7, 1, 8, 2, 6, 3], kind);
      expect(isHeap(built.model)).toBe(true);
      expectValidFrames(built.frames, HEAP_CODE.build.length);

      const ins = engine.insert(built.model, kind === 'min' ? 0 : 99);
      expect(isHeap(ins.model)).toBe(true);
      expect(ins.model.items[0].value).toBe(kind === 'min' ? 0 : 99);
      expectValidFrames(ins.frames, HEAP_CODE.insert.length);

      let m = ins.model;
      const out: number[] = [];
      while (m.items.length) {
        const r = engine.extract(m);
        out.push(m.items[0].value);
        m = r.model;
        expect(isHeap(m)).toBe(true);
      }
      const sorted = [...out].sort((a, b) => (kind === 'min' ? a - b : b - a));
      expect(out).toEqual(sorted);
      expect(engine.extract(m).ok).toBe(false);
    });
  }

  it('keeps tree and array views in sync with stable ids', () => {
    const m = engine.seed();
    const v = engine.view(m);
    expect(v.nodes.length).toBe(m.items.length);
    expect(v.rows![0].cells.map((c) => c.value)).toEqual(m.items.map((i) => i.value));
    expect(v.edges.length).toBe(m.items.length - 1);
  });
});
