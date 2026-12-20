import { TestBed } from '@angular/core/testing';
import { ComplexityLabStore } from './complexity-lab-store';

describe('ComplexityLabStore', () => {
  let store: ComplexityLabStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ComplexityLabStore] });
    store = TestBed.inject(ComplexityLabStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with a sorting experiment ready to play', () => {
    expect(store.family()).toBe('sorting');
    expect(store.sizes()).toEqual([16, 32, 64, 128, 256, 512, 1024]);
    expect(store.player.total()).toBe(store.sizes().length + 2);
    expect(store.view().series.every((s) => s.points.length === 0)).toBe(true);
    store.player.last();
    expect(store.view().series.find((s) => s.id === 'bubble')?.fit).toBe('n²');
    expect(store.yMax()).toBeGreaterThan(100_000);
  });

  it('keeps at least one algorithm and preserves the catalogue order', () => {
    store.toggleAlgorithm('heap');
    expect(store.algorithms()).toEqual(['bubble', 'insertion', 'merge', 'quick', 'heap']);
    for (const id of ['bubble', 'insertion', 'merge', 'quick', 'heap'] as const) {
      store.toggleAlgorithm(id);
    }
    expect(store.algorithms()).toEqual(['heap']);
    store.toggleAlgorithm('binary');
    expect(store.algorithms()).toEqual(['heap']);
  });

  it('switches to searching with comparisons only', () => {
    store.setMetric('writes');
    store.setFamily('searching');
    expect(store.algorithms()).toEqual(['linear', 'jump', 'binary']);
    expect(store.shape()).toBe('miss');
    expect(store.metric()).toBe('comparisons');
    store.setMetric('total');
    expect(store.metric()).toBe('comparisons');
    store.setShape('random');
    expect(store.shape()).toBe('miss');
  });

  it('accepts and validates custom sizes', () => {
    expect(store.setCustomSizes('')).toContain('at least three');
    expect(store.setCustomSizes('100, abc')).toContain('"abc"');
    expect(store.setCustomSizes('1, 10, 100')).toContain('between');
    expect(store.setCustomSizes('100, 100, 200')).toContain('three different');
    expect(store.setCustomSizes('400 100 200')).toBe('');
    expect(store.sizes()).toEqual([100, 200, 400]);
    store.setMaxN(256);
    expect(store.customSizes()).toBeNull();
    expect(store.sizes().at(-1)).toBe(256);
  });

  it('changes the scale without re-measuring', () => {
    store.player.seek(3);
    store.setScale('log');
    expect(store.scale()).toBe('log');
    expect(store.player.index()).toBe(3);
  });

  it('re-measures on new random data', () => {
    store.reshuffle();
    expect(store.player.index()).toBe(0);
    expect(store.player.total()).toBeGreaterThan(2);
  });
});
