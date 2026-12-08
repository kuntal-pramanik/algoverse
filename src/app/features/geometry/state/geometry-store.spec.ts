import { TestBed } from '@angular/core/testing';
import { GeometryStore } from './geometry-store';

describe('GeometryStore', () => {
  let store: GeometryStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [GeometryStore] });
    store = TestBed.inject(GeometryStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with Graham scan on the scatter preset', () => {
    expect(store.algorithm()).toBe('graham');
    expect(store.points().length).toBe(16);
    expect(store.player.total()).toBeGreaterThan(5);
  });

  it('switches to closest pair with the cluster preset', () => {
    store.setAlgorithm('closest');
    expect(store.presetId()).toBe('clusters');
    expect(store.minPoints()).toBe(2);
    store.player.last();
    expect(store.view().result).toMatch(/Closest pair/);
  });

  it('adds clicked points, rejects duplicates and applies typed points', () => {
    const n = store.points().length;
    store.addPoint(1, 1);
    expect(store.points().length).toBe(n + 1);
    expect(store.player.playing()).toBe(false);
    store.addPoint(1, 1);
    expect(store.error()).toMatch(/already a point/);
    expect(store.applyText('0,0 100,0 50,100 50,40')).toBe(true);
    store.player.last();
    expect(store.view().list.items.length).toBe(3);
    expect(store.applyText('1,1')).toBe(false);
  });

  it('clear and run guard against too few points; random gives fresh points', () => {
    store.clear();
    expect(store.points().length).toBe(0);
    store.run();
    expect(store.error()).toMatch(/at least 3/);
    store.random(10);
    expect(store.points().length).toBe(10);
    expect(store.error()).toBe('');
  });
});
