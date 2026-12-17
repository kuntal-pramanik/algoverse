import { TestBed } from '@angular/core/testing';
import { SortingEngine } from './sorting-engine';
import { SortingRaceEngine } from './sorting-race-engine';

describe('SortingRaceEngine', () => {
  let race: SortingRaceEngine;
  let sorting: SortingEngine;
  const values = [34, 7, 23, 32, 5, 62, 14, 9, 51, 3];

  beforeEach(() => {
    race = TestBed.inject(SortingRaceEngine);
    sorting = TestBed.inject(SortingEngine);
  });

  it('runs both lanes on the same input until the slower one finishes', () => {
    const frames = race.race('bubble', 'merge', values);
    const bubble = sorting.generate('bubble', values).length - 1;
    const merge = sorting.generate('merge', values).length - 1;
    expect(frames.length).toBe(Math.max(bubble, merge) + 1);
    const last = frames.at(-1)!.state;
    const sorted = [...values].sort((a, b) => a - b);
    for (const lane of last.lanes) {
      expect(lane.done).toBe(true);
      expect(lane.sort.bars.map((b) => b.value)).toEqual(sorted);
    }
    expect(last.lanes[0].steps).toBe(bubble);
    expect(last.lanes[1].steps).toBe(merge);
  });

  it('names the winner and keeps a finished lane on its final frame', () => {
    const frames = race.race('bubble', 'quick', values);
    const last = frames.at(-1)!.state;
    const [a, b] = last.lanes;
    const expected = a.steps === b.steps ? 'tie' : a.steps < b.steps ? 'bubble' : 'quick';
    expect(last.winner).toBe(expected);
    const fast = Math.min(a.steps, b.steps);
    expect(frames[fast - 1].state.winner).toBeUndefined();
    expect(frames[fast].state.winner).toBe(expected);
    const loser = a.steps > b.steps ? 0 : 1;
    const after = frames[fast + 1]?.state.lanes[1 - loser];
    if (after) expect(after.step).toBe(fast);
    expect(frames.at(-1)!.note).toMatch(/wins|tie/);
  });

  it('narrates every step and exposes live counters', () => {
    const frames = race.race('insertion', 'heap', values);
    expect(frames[0].note).toContain('Insertion vs Heap');
    for (const f of frames) {
      expect(f.note.length).toBeGreaterThan(10);
      expect(f.vars?.['Insertion comparisons']).toBe(f.state.lanes[0].sort.comparisons);
      expect(f.vars?.['Heap writes']).toBe(f.state.lanes[1].sort.writes);
    }
  });

  it('declares a tie when both need the same number of steps', () => {
    const frames = race.race('bubble', 'cocktail', [1, 2, 3, 4]);
    const last = frames.at(-1)!;
    if (last.state.lanes[0].steps === last.state.lanes[1].steps) {
      expect(last.state.winner).toBe('tie');
      expect(last.note).toContain('tie');
    }
  });
});
