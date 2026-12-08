import { TestBed } from '@angular/core/testing';
import { TRIE_CODE, TRIE_SEED, TrieEngine } from './trie-engine';
import { expectValidFrames } from './tree-invariants.spec-helpers';

describe('TrieEngine', () => {
  let engine: TrieEngine;
  beforeEach(() => (engine = TestBed.inject(TrieEngine)));

  it('stores and lists words in sorted order', () => {
    expect(engine.words(engine.seed())).toEqual([...TRIE_SEED].sort());
  });

  it('inserts, searches and distinguishes prefixes from words', () => {
    const r = engine.insert(engine.seed(), 'team');
    expect(r.ok).toBe(true);
    expectValidFrames(r.frames, TRIE_CODE.insert.length);
    expect(engine.search(r.model, 'team').ok).toBe(true);
    expect(engine.search(r.model, 'tea').ok).toBe(true);
    expect(engine.search(r.model, 'te').ok).toBe(false);
    expect(engine.search(r.model, 'xyz').ok).toBe(false);
    expect(engine.insert(r.model, 'team').ok).toBe(false);
  });

  it('finds every word with a prefix', () => {
    const r = engine.prefix(engine.seed(), 'te');
    const found = r.frames.at(-1)!.state.rows![0].cells.map((c) => c.value);
    expect(found).toEqual(['tea', 'ten']);
    expect(engine.prefix(engine.seed(), 'zz').ok).toBe(false);
  });

  it('deletes words and prunes unused nodes only', () => {
    const m = engine.seed();
    const before = engine.view(m).nodes.length;
    const r = engine.delete(m, 'tool');
    expect(engine.words(r.model)).not.toContain('tool');
    expect(engine.words(r.model)).toContain('to');
    expect(engine.view(r.model).nodes.length).toBe(before - 2);
    expect(engine.delete(m, 'te').ok).toBe(false);
  });
});
