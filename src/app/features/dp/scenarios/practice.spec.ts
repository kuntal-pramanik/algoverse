import { defaultsOf } from '../../../layout/scenario-page/scenario';
import { executeLab } from '../../../shared/sandbox/lab-exec';
import { DP_PRACTICE } from './dp-practice';
import { DP_SANDBOX } from './dp-sandbox';
import { tableProblem } from './tables';

const base = defaultsOf(DP_PRACTICE);
const last = (v: Record<string, string>) =>
  tableProblem({ ...base, ...v })
    .table.at(-1)!
    .at(-1);

describe('dp practice and sandbox', () => {
  it('knows the right answers', () => {
    expect(last({ task: 'lcs', a: 'ABCBDAB', b: 'BDCABA' })).toBe(4);
    expect(last({ task: 'edit', a: 'KITTEN', b: 'SITTING' })).toBe(3);
    expect(last({ task: 'grid' })).toBe(7);
    expect(last({ task: 'stairs', n: '5' })).toBe(8);
    expect(() => last({ task: 'grid', grid: '1 2; 3' })).toThrow(/equal length/);
  });

  it('practice explains each cell and refuses wrong values', () => {
    const ex = DP_PRACTICE.create({ ...base, task: 'lcs' });
    expect(ex.question()).toContain('row "C", column "C"');
    expect(ex.answer('5').note).toContain('diagonal + 1');
    expect(ex.answer('x').right).toBe(false);
    expect(ex.answer('1').note).toBe('Right: C = C, so 0 + 1 = 1.');
    while (ex.question()) expect(ex.answer(ex.solution()).right).toBe(true);
    expect(ex.summary()).toContain('3');
  });

  it('sandbox accepts right code and points at the first wrong cell', () => {
    const run = (task: string, code: string) => {
      const v = { ...base, task, a: 'CAB', b: 'ABC' };
      return DP_SANDBOX.frames(v, executeLab(code, DP_SANDBOX.prepare(v), 900)).at(-1)!;
    };
    const starter = (id: string) => DP_SANDBOX.starters.find((s) => s.id === id)!.code;
    for (const id of ['stairs', 'lcs', 'grid'])
      expect(run(id, starter(id)).vars!['ok'], id).toBe(true);
    expect(run('edit', starter('edit')).vars!['ok']).toBe(false);
    expect(run('stairs', 'set(0, 0, 1)').note).toContain('never filled');
    expect(run('stairs', 'get(0, 3)').note).toContain('still empty');
  });
});
