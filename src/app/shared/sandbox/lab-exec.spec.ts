import { LabInput, executeLab } from './lab-exec';

const search: LabInput = {
  tool: 'search',
  params: ['n', 'target', 'peek'],
  values: { n: 3, target: 8 },
  list: [2, 5, 8],
};

describe('executeLab', () => {
  it('contains no object spread, which the bundler would turn into a missing helper', () => {
    expect(executeLab.toString()).not.toMatch(/\{\s*\.\.\.|__spread/);
  });

  it('records the calls of a search', () => {
    const r = executeLab(
      'for (let i = 0; i < n; i++) if (peek(i) === target) return i;',
      search,
      99,
    );
    expect(r.returned).toBe(2);
    expect(r.ops.map((o) => o.result)).toEqual([2, 5, 8]);
  });

  it('reports errors, bad positions and endless loops', () => {
    expect(executeLab('peek(7)', search, 99).error).toContain('outside 0 … 2');
    expect(executeLab('oops(', search, 99).error).toContain('SyntaxError');
    const loop = executeLab('while (true) peek(0);', search, 20);
    expect([loop.truncated, loop.ops.length, loop.error]).toEqual([true, 20, null]);
  });

  it('offers graph and table tools', () => {
    const graph: LabInput = {
      tool: 'graph',
      params: ['start', 'neighbours', 'visit', 'weight'],
      values: { start: 'A' },
      links: { A: [['B', 4]], B: [['A', 4]] },
    };
    const g = executeLab(
      'visit(start); for (const v of neighbours(start)) visit(v); return weight("A", "B");',
      graph,
      99,
    );
    expect(g.ops.map((o) => o.name + o.args)).toEqual(['visitA', 'neighboursA', 'visitB']);
    expect(g.returned).toBe(4);
    expect(executeLab('visit("Z")', graph, 99).error).toContain('no vertex "Z"');

    const table: LabInput = { tool: 'table', params: ['get', 'set'], values: {}, rows: 1, cols: 2 };
    expect(executeLab('set(0, 0, 3); return get(0, 0) + 1;', table, 99).returned).toBe(4);
    expect(executeLab('get(0, 1)', table, 99).error).toContain('still empty');
    expect(executeLab('set(0, 1, "x")', table, 99).error).toContain('not a number');
  });

  it('is self-contained, so it survives being turned into source text', () => {
    const copy = new Function(`return ${executeLab.toString()}`)() as typeof executeLab;
    expect(copy('return peek(1)', search, 9).returned).toBe(5);
  });
});
