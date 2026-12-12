import { CallTracker, callStatus } from './calls';

describe('CallTracker', () => {
  it('builds a tree and a stack as calls enter and return', () => {
    const t = new CallTracker();
    const root = t.enter('f(3)', '3');
    const a = t.enter('f(2)', '2');
    const mid = t.snapshot();
    t.exit('1');
    const b = t.enter('f(1)', '1');
    t.exit('0');
    t.exit('done');
    const end = t.snapshot();

    expect(mid.size).toBe(2);
    expect(mid.stack).toEqual([root, a]);
    expect(callStatus(mid, a)).toBe('running');
    expect(callStatus(mid, root)).toBe('waiting');

    expect(end.size).toBe(3);
    expect(end.stack).toEqual([]);
    expect(end.nodes[b].parent).toBe(root);
    expect(end.nodes[b].depth).toBe(1);
    expect(end.nodes[root].result).toBe('done');
    expect(callStatus(end, a)).toBe('done');
    expect(t.depth).toBe(0);
  });

  it('keeps earlier snapshots unchanged in size and stack', () => {
    const t = new CallTracker();
    t.enter('g()');
    const first = t.snapshot();
    t.enter('h()');
    t.exit();
    expect(first.size).toBe(1);
    expect(first.stack).toEqual([0]);
  });
});
