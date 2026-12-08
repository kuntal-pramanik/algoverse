import { TestBed } from '@angular/core/testing';
import { ColoringStore } from './coloring-store';
import { CombinationStore } from './combination-store';
import { KnightStore } from './knight-store';
import { MazeStore } from './maze-store';
import { WordSearchStore } from './word-search-store';

describe('puzzle stores', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [MazeStore, ColoringStore, KnightStore, CombinationStore, WordSearchStore],
    }),
  );

  it('MazeStore toggles walls (not start/exit), switches presets and validates size', () => {
    const s = TestBed.inject(MazeStore);
    expect(s.player.total()).toBeGreaterThan(2);
    const before = s.maze()[0][1];
    s.toggle(0, 1);
    expect(s.maze()[0][1]).toBe(1 - before);
    s.toggle(0, 0);
    expect(s.maze()[0][0]).toBe(1);
    s.preset('blocked');
    s.player.last();
    expect(s.view()!.solved).toBe(false);
    expect(s.random(3, 1)).toContain('from 4 to 8');
    expect(s.random(6, 1)).toBeNull();
    expect(s.size()).toBe(6);
    s.player.dispose();
  });

  it('ColoringStore validates colours and custom graphs', () => {
    const s = TestBed.inject(ColoringStore);
    expect(s.setColors(5)).toContain('1, 2, 3 or 4');
    expect(s.setColors(4)).toBeNull();
    expect(s.setCustom('A-B, B-C, C-A')).toBeNull();
    expect(s.preset()).toBe('custom');
    expect(s.graph().nodes.length).toBe(3);
    s.setPreset('wheel');
    expect(s.graph().nodes.length).toBe(6);
    s.player.dispose();
  });

  it('KnightStore restricts plain backtracking to small boards', () => {
    const s = TestBed.inject(KnightStore);
    expect(s.configure(8, 'plain')).toContain('limited');
    expect(s.configure(4, 'warnsdorff')).toContain('from 5 to 8');
    expect(s.configure(6, 'warnsdorff')).toBeNull();
    expect(s.n()).toBe(6);
    s.player.dispose();
  });

  it('CombinationStore and WordSearchStore validate input', () => {
    const c = TestBed.inject(CombinationStore);
    expect(c.apply('1, 2', 5)).toContain('between 2 and 12');
    expect(c.apply('2, 3', 99)).toContain('Target');
    expect(c.apply('3, 2, 3', 6)).toBeNull();
    expect(c.candidates()).toEqual([3, 2]);
    c.player.dispose();

    const w = TestBed.inject(WordSearchStore);
    expect(w.apply('AB CDE', 'AB')).toContain('same number');
    expect(w.apply('AB CD', 'A1')).toContain('only contain letters');
    expect(w.apply('ab cd', 'acd')).toBeNull();
    expect(w.board()).toEqual(['AB', 'CD']);
    w.player.last();
    expect(w.view()!.solved).toBe(true);
    w.player.dispose();
  });
});
