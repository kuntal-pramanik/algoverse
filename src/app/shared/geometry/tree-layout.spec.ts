import { circleLayout, layoutTree } from './tree-layout';

interface N {
  id: number;
  kids: (N | null)[];
}

describe('layoutTree', () => {
  it('centres parent above children', () => {
    const root: N = {
      id: 1,
      kids: [
        { id: 2, kids: [] },
        { id: 3, kids: [] },
      ],
    };
    const pos = layoutTree(
      root,
      (n) => n.kids,
      (n) => n.id,
    );
    const p = pos.get(1)!;
    const l = pos.get(2)!;
    const r = pos.get(3)!;
    expect(p.x).toBe((l.x + r.x) / 2);
    expect(l.y).toBeGreaterThan(p.y);
  });

  it('handles empty trees', () => {
    expect(
      layoutTree<N>(
        null,
        (n) => n.kids,
        (n) => n.id,
      ).size,
    ).toBe(0);
  });

  it('treats 0 as a real node (index-based trees)', () => {
    const kids: Record<number, number[]> = { 0: [1, 2], 1: [], 2: [] };
    const pos = layoutTree<number>(
      0,
      (i) => kids[i],
      (i) => i,
    );
    expect(pos.size).toBe(3);
  });

  it('places points on a circle', () => {
    expect(circleLayout(4, 0, 0, 10)[0]).toEqual({ x: 0, y: -10 });
  });
});
