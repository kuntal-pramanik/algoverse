import { BURST_BALLOONS } from './burst-balloons';
import { DIGIT_DP } from './digit-dp';
import { EGG_DROP } from './egg-drop';
import { TREE_DP, parseTree } from './tree-dp';
import { TSP, parseDistances } from './tsp';

const permutations = <T>(a: readonly T[]): T[][] =>
  a.length
    ? a.flatMap((x, i) => permutations(a.filter((_, j) => j !== i)).map((p) => [x, ...p]))
    : [[]];

describe('dp scenarios', () => {
  it('travelling salesman matches trying every tour', () => {
    for (const dist of [
      TSP.fields[0].default,
      '0 2 9 10 7; 2 0 6 4 3; 9 6 0 8 5; 10 4 8 0 6; 7 3 5 6 0',
      '0 1 9; 9 0 1; 1 9 0',
    ]) {
      const d = parseDistances(dist);
      const cost = (p: number[]) =>
        [0, ...p].reduce((s, c, i, a) => s + d[c][a[(i + 1) % a.length]], 0);
      const want = Math.min(...permutations(d.map((_, i) => i).slice(1)).map(cost));
      const vars = TSP.run({ dist }).at(-1)!.vars!;
      expect(vars['cost']).toBe(want);
      const tour = [...(vars['tour'] as string)].map((c) => c.charCodeAt(0) - 65);
      expect([tour[0], tour.at(-1)]).toEqual([0, 0]);
      expect(cost(tour.slice(1, -1))).toBe(want);
    }
    expect(() => TSP.run({ dist: '0 1; 1 0' })).toThrow(/3 to 5 rows/);
    expect(() => TSP.run({ dist: '0 1 2; 1 0; 2 1 0' })).toThrow(/needs 3/);
  });

  it('tree dp finds the best independent set', () => {
    const best = (values: string, edges: string) => TREE_DP.run({ values, edges }).at(-1)!.vars!;
    expect(best('A:10, B:4, C:5, D:8, E:6, F:3, G:7', 'A-B, A-C, B-D, B-E, C-F, C-G')['best']).toBe(
      34,
    );
    expect(best('A:5, B:9, C:4, D:8, E:1', 'A-B, B-C, C-D, D-E')).toEqual({
      best: 17,
      chosen: 'B D',
    });
    expect(best('A:1', '')['best']).toBe(1);
    expect(() => parseTree('A:1, B:2', '')).toThrow(/one tree/);
    expect(() => parseTree('A:1, B:2, C:3', 'B-C, C-B')).toThrow(/loop/);
    expect(() => parseTree('A:1, B:2, C:3', 'A-C, B-C')).toThrow(/two parents/);
  });

  it('digit dp agrees with counting', () => {
    for (const [n, sum] of [
      [352, 7],
      [999, 0],
      [5000, 14],
      [7, 7],
      [1, 20],
    ]) {
      let want = 0;
      for (let i = 0; i <= n; i++)
        if ([...String(i)].reduce((s, c) => s + Number(c), 0) === sum) want++;
      expect(DIGIT_DP.run({ n: String(n), sum: String(sum) }).at(-1)!.vars!['count']).toBe(want);
    }
  });

  it('egg drop and burst balloons give the known answers', () => {
    const eggs = (e: number, f: number) =>
      EGG_DROP.run({ eggs: String(e), floors: String(f) }).at(-1)!.vars!['answer'];
    expect([eggs(1, 8), eggs(2, 10), eggs(3, 14), eggs(2, 6)]).toEqual([8, 4, 4, 3]);
    const burst = (balloons: string) => BURST_BALLOONS.run({ balloons }).at(-1)!.vars!['answer'];
    expect(burst('3, 1, 5, 8')).toBe(167);
    expect(burst('1, 5')).toBe(10);
    expect(burst('7')).toBe(7);
  });
});
