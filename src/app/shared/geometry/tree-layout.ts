export interface LayoutPoint {
  readonly x: number;
  readonly y: number;
}

export interface TreeLayoutOptions {
  /** Horizontal distance between neighbouring leaves. */
  readonly xGap?: number;
  /** Vertical distance between levels. */
  readonly yGap?: number;
  /** Padding added to every coordinate. */
  readonly pad?: number;
}

/**
 * Tidy tree layout for any (n-ary) tree: leaves are placed left→right,
 * parents centred above their children. Binary trees can pass `null`
 * children to keep left/right sides visually distinct.
 */
export function layoutTree<T>(
  root: T | null | undefined,
  children: (node: T) => readonly (T | null | undefined)[],
  id: (node: T) => string | number,
  options: TreeLayoutOptions = {},
): Map<string | number, LayoutPoint> {
  const { xGap = 56, yGap = 76, pad = 36 } = options;
  const out = new Map<string | number, LayoutPoint>();
  if (root === null || root === undefined) return out;
  let cursor = 0;

  const visit = (node: T, depth: number): number => {
    const kids = children(node);
    const real = kids.filter((k): k is T => k !== null && k !== undefined);
    let x: number;
    if (real.length === 0) {
      x = cursor;
      cursor += 1;
    } else {
      const xs: number[] = [];
      const binary = kids.length === 2;
      kids.forEach((k) => {
        if (k !== null && k !== undefined) {
          xs.push(visit(k, depth + 1));
        } else if (binary) {
          // reserve half a slot for a missing side so left/right are readable
          xs.push(cursor);
          cursor += 0.5;
        }
      });
      x = (Math.min(...xs) + Math.max(...xs)) / 2;
    }
    out.set(id(node), { x, y: depth });
    return x;
  };

  visit(root, 0);
  for (const [k, p] of out) {
    out.set(k, { x: pad + p.x * xGap, y: pad + p.y * yGap });
  }
  return out;
}

/** Evenly places `n` points on a circle – handy for preset graphs and rings. */
export function circleLayout(n: number, cx: number, cy: number, r: number): LayoutPoint[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.round(cx + r * Math.cos(a)), y: Math.round(cy + r * Math.sin(a)) };
  });
}
