import { SANDBOX_EXAMPLES, executeSandbox } from './sandbox-exec';

describe('executeSandbox', () => {
  const values = [5, 1, 4, 2, 8, 3];
  const sorted = [...values].sort((a, b) => a - b);

  it('runs every working example and records its operations', () => {
    for (const ex of SANDBOX_EXAMPLES.filter((e) => e.id !== 'buggy')) {
      const r = executeSandbox(ex.code, values, 3000);
      expect(r.error, ex.id).toBeNull();
      expect(r.final, ex.id).toEqual(sorted);
      expect(r.ops.some((o) => o.op === 'compare')).toBe(true);
      expect(r.ops.some((o) => o.op === 'swap')).toBe(true);
    }
  });

  it('leaves the buggy example unsorted', () => {
    const buggy = SANDBOX_EXAMPLES.find((e) => e.id === 'buggy')!;
    const r = executeSandbox(buggy.code, values, 3000);
    expect(r.error).toBeNull();
    expect(r.final).not.toEqual(sorted);
  });

  it('compare returns the sign of a[i] − a[j] and never changes the input', () => {
    const r = executeSandbox('compare(0, 1); compare(1, 0); compare(2, 2);', [9, 3, 7], 10);
    expect(r.ops.map((o) => (o.op === 'compare' ? o.r : null))).toEqual([1, -1, 0]);
    expect(r.final).toEqual([9, 3, 7]);
  });

  it('reports bad indices, syntax errors and thrown errors', () => {
    expect(executeSandbox('swap(0, n);', [1, 2], 10).error).toMatch(/RangeError: swap index 2/);
    expect(executeSandbox('compare(0.5, 1);', [1, 2], 10).error).toMatch(/compare index 0.5/);
    expect(executeSandbox('for (;;', [1, 2], 10).error).toMatch(/SyntaxError/);
    expect(executeSandbox('throw new Error("nope")', [1, 2], 10).error).toBe('Error: nope');
  });

  it('stops at the operation limit', () => {
    const r = executeSandbox('while (true) compare(0, 1);', [1, 2], 25);
    expect(r.truncated).toBe(true);
    expect(r.error).toBeNull();
    expect(r.ops.length).toBe(25);
  });

  it('is self-contained so it can be sent to a worker as source text', () => {
    const standalone = new Function(
      `return ${executeSandbox.toString()}`,
    )() as typeof executeSandbox;
    expect(standalone('swap(0, 1);', [2, 1], 5).final).toEqual([1, 2]);
  });
});
