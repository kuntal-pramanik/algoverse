import { defaultsOf } from '../../../layout/scenario-page/scenario';
import { executeLab } from '../../../shared/sandbox/lab-exec';
import { SEARCH_LABELS } from '../models/searching';
import { SEARCH_RACE } from './search-race';
import { SEARCH_SANDBOX } from './search-sandbox';
import { BINARY_SEARCH_ANSWER, loadDays } from './binary-search-answer';
import { QUICKSELECT } from './quickselect';

describe('searching scenarios', () => {
  it('quickselect finds the k-th smallest value for every k', () => {
    const a = [7, 2, 9, 4, 11, 5, 5, 3];
    const sorted = [...a].sort((x, y) => x - y);
    for (let k = 1; k <= a.length; k++) {
      const last = QUICKSELECT.run({ values: a.join(','), k: String(k) }).at(-1)!;
      expect(last.vars!['answer']).toBe(sorted[k - 1]);
    }
    expect(() => QUICKSELECT.run({ values: '1, 2', k: '3' })).toThrow(/at most 2/);
  });

  it('binary search on the answer matches trying every capacity', () => {
    const w = [3, 2, 2, 4, 1, 4, 9, 2];
    for (let days = 1; days <= w.length; days++) {
      let cap = Math.max(...w);
      while (loadDays(w, cap).at(-1)! > days) cap++;
      const last = BINARY_SEARCH_ANSWER.run({ weights: w.join(' '), days: String(days) }).at(-1)!;
      expect(last.vars!['answer']).toBe(cap);
    }
    expect(() => BINARY_SEARCH_ANSWER.run({ weights: '1 2', days: '3' })).toThrow();
  });

  it('search race counts the looks of both lanes', () => {
    const values = { ...defaultsOf(SEARCH_RACE), values: '1 2 3 4 5 6 7', target: '7' };
    const last = SEARCH_RACE.run(values).at(-1)!;
    expect(last.vars![`${SEARCH_LABELS.linear}: looks`]).toBe(7);
    expect(last.vars![`${SEARCH_LABELS.binary}: looks`]).toBe(3);
    expect(last.state.lanes!.map((l) => !!l.best)).toEqual([false, true]);
  });

  it('search sandbox checks the answer, also for missing numbers', () => {
    const run = (code: string, target: number) => {
      const v = { values: '2, 5, 8, 11', target: String(target) };
      return SEARCH_SANDBOX.frames(v, executeLab(code, SEARCH_SANDBOX.prepare(v), 500)).at(-1)!;
    };
    const starter = (id: string) => SEARCH_SANDBOX.starters.find((s) => s.id === id)!.code;
    for (const target of [2, 5, 8, 11, 7])
      for (const id of ['linear', 'binary'])
        expect(run(starter(id), target).note, `${id} ${target}`).toMatch(/^Right!/);
    expect([2, 5, 8, 11].some((t) => run(starter('bug'), t).note.startsWith('Not quite'))).toBe(
      true,
    );
    expect(run('peek(9)', 5).note).toContain('outside 0 … 3');
  });
});
