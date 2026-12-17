import { TestBed } from '@angular/core/testing';
import { MAX_RACE_SIZE, SortingRaceStore } from './sorting-race-store';

describe('SortingRaceStore', () => {
  let store: SortingRaceStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SortingRaceStore] });
    store = TestBed.inject(SortingRaceStore);
  });

  afterEach(() => store.player.dispose());

  it('starts with Bubble vs Quick ready to play', () => {
    expect(store.left()).toBe('bubble');
    expect(store.right()).toBe('quick');
    expect(store.player.total()).toBeGreaterThan(10);
    expect(store.view()?.lanes.map((l) => l.id)).toEqual(['bubble', 'quick']);
  });

  it('changes a lane and swaps lanes when the same algorithm is chosen', () => {
    store.setLane('left', 'merge');
    expect(store.left()).toBe('merge');
    store.setLane('right', 'merge');
    expect(store.right()).toBe('merge');
    expect(store.left()).toBe('quick');
  });

  it('clamps the size and uses custom values', () => {
    store.setSize(500);
    expect(store.size()).toBe(MAX_RACE_SIZE);
    expect(store.input().length).toBe(MAX_RACE_SIZE);
    store.setCustom([5, 1, 4]);
    expect(store.input()).toEqual([5, 1, 4]);
    store.player.last();
    expect(store.view()?.lanes[0].sort.bars.map((b) => b.value)).toEqual([1, 4, 5]);
    store.setCustom([7]);
    expect(store.input()).toEqual([5, 1, 4]);
  });

  it('regenerates for a preset', () => {
    store.setPreset('reversed');
    expect(store.preset()).toBe('reversed');
    const a = store.input();
    expect([...a].sort((x, y) => y - x)).toEqual(a);
  });
});
