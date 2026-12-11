import { TestBed } from '@angular/core/testing';
import { GraphStore } from './graph-store';

describe('GraphStore', () => {
  let store: GraphStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [GraphStore] });
    store = TestBed.inject(GraphStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with BFS on its default graph and autoplays', () => {
    expect(store.algorithm()).toBe('bfs');
    expect(store.preset().id).toBe('social');
    expect(store.player.total()).toBeGreaterThan(5);
    expect(store.player.playing()).toBe(true);
  });

  it('switches to a compatible preset when the algorithm changes', () => {
    store.selectAlgorithm('kruskal');
    expect(store.preset().id).toBe('mesh');
    expect(store.needsStart()).toBe(false);
    store.selectAlgorithm('topological-sort');
    expect(store.preset().directed).toBe(true);
  });

  it('picks start and target from canvas clicks', () => {
    store.selectAlgorithm('dijkstra');
    store.pickNode('B');
    expect(store.start()).toBe('B');
    store.setClickMode('target');
    store.pickNode('G');
    expect(store.target()).toBe('G');
    store.player.last();
    expect(store.view().result).toMatch(/Path B/);
    store.pickNode('B');
    expect(store.target()).toBe('G');
  });

  it('accepts a custom graph and rejects invalid / incompatible ones', () => {
    expect(store.applyCustom('X-Y 3, Y-Z 1')).toBe(true);
    expect(store.preset().id).toBe('custom');
    expect(store.start()).toBe('X');
    expect(store.presets()[0].id).toBe('custom');
    expect(store.applyCustom('nonsense')).toBe(false);
    expect(store.error()).toMatch(/not an edge/);
    store.selectAlgorithm('topological-sort');
    expect(store.applyCustom('A-B, B-C')).toBe(false);
    expect(store.error()).toMatch(/directed/);
  });

  it('max-flow uses the preset sink as target and validates custom pipes', () => {
    store.selectAlgorithm('max-flow');
    expect(store.preset().id).toBe('flow');
    expect(store.start()).toBe('S');
    expect(store.target()).toBe('T');
    store.player.last();
    expect(store.view().result).toBe('Max flow 23 = min cut 23');
    expect(store.applyCustom('S-A 3, A-T 2')).toBe(false);
    expect(store.error()).toMatch(/one way/);
    expect(store.applyCustom('S>A 3, A>T 2')).toBe(true);
    store.player.last();
    expect(store.view().result).toBe('Max flow 2 = min cut 2');
  });

  it('rejects directed graphs for undirected-only algorithms', () => {
    store.selectAlgorithm('articulation');
    expect(store.applyCustom('A>B, B>C')).toBe(false);
    expect(store.error()).toMatch(/undirected/);
    store.selectAlgorithm('scc');
    expect(store.preset().directed).toBe(true);
  });

  it('runs Dijkstra on a negative edge on purpose and reveals the wrong distances', () => {
    store.selectAlgorithm('dijkstra');
    expect(store.applyCustom('S>A 1, S>B 4, B>A -4, A>C 1')).toBe(false);
    expect(store.loadCounterexample('S>A 1, S>B 4, B>A -4, A>C 1')).toBe(true);
    expect(store.failDemo()).toBe(true);
    expect(store.presets()[0].id).toBe('custom');
    store.player.last();
    expect(store.player.current()!.note).toContain('A is 0, not 1');
    expect(store.view().nodes['A']).toBe('removed');
    store.selectAlgorithm('bfs');
    expect(store.failDemo()).toBe(false);
    store.selectAlgorithm('dijkstra');
    expect(store.preset().id).not.toBe('custom');
  });

  it('keeps drawn vertex positions for a drawn graph', () => {
    expect(store.applyCustom('A-B 2, B-C 3', { A: { x: 10, y: 20 }, B: { x: 200, y: 20 } })).toBe(
      true,
    );
    const p = store.preset();
    expect(p.name).toBe('Your drawing');
    expect(p.nodes.find((n) => n.id === 'A')).toMatchObject({ x: 10, y: 20 });
    // C had no drawn position: it keeps the automatic layout
    expect(p.nodes.find((n) => n.id === 'C')?.x).toEqual(expect.any(Number));
  });
});
