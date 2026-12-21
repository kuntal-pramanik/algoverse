import { VisualState } from '../../../shared/visual/visual-state';
import { GraphPanel, treePanel } from '../../../ui/scene-view/scene';

export interface RotNode {
  readonly key: number;
  /** Heap priority (treaps only). */
  readonly priority: number;
  left: RotNode | null;
  right: RotNode | null;
  parent: RotNode | null;
}

/** Binary search tree with parent links and single rotations, shared by treap and splay tree. */
export class RotatingTree {
  root: RotNode | null = null;
  size = 0;
  marks = new Map<number, VisualState>();

  find(key: number): { node: RotNode | null; last: RotNode | null; path: RotNode[] } {
    const path: RotNode[] = [];
    let node = this.root;
    while (node) {
      path.push(node);
      if (node.key === key) return { node, last: node, path };
      node = key < node.key ? node.left : node.right;
    }
    return { node: null, last: path.at(-1) ?? null, path };
  }

  attach(key: number, parent: RotNode | null, priority = 0): RotNode {
    const node: RotNode = { key, priority, left: null, right: null, parent };
    if (!parent) this.root = node;
    else if (key < parent.key) parent.left = node;
    else parent.right = node;
    this.size++;
    return node;
  }

  /** Rotates `x` above its parent; the order of the keys never changes. */
  rotateUp(x: RotNode): void {
    const p = x.parent!;
    const g = p.parent;
    if (p.left === x) {
      p.left = x.right;
      if (x.right) x.right.parent = p;
      x.right = p;
    } else {
      p.right = x.left;
      if (x.left) x.left.parent = p;
      x.left = p;
    }
    p.parent = x;
    this.replaceChild(g, p, x);
  }

  /** Puts `to` where `from` hangs below `parent` (or at the root). */
  replaceChild(parent: RotNode | null, from: RotNode, to: RotNode | null): void {
    if (!parent) this.root = to;
    else if (parent.left === from) parent.left = to;
    else parent.right = to;
    if (to) to.parent = parent;
  }

  keys(): number[] {
    const out: number[] = [];
    const walk = (n: RotNode | null): void => {
      if (!n) return;
      walk(n.left);
      out.push(n.key);
      walk(n.right);
    };
    walk(this.root);
    return out;
  }

  height(n: RotNode | null = this.root): number {
    return n ? 1 + Math.max(this.height(n.left), this.height(n.right)) : 0;
  }

  panel(label: string, sub?: (n: RotNode) => string): GraphPanel {
    return treePanel(
      label,
      this.root,
      (n) => [n.left, n.right],
      (n) => ({
        id: n.key,
        label: String(n.key),
        sub: sub?.(n),
        state: this.marks.get(n.key) ?? 'default',
      }),
      { yGap: sub ? 82 : 70 },
    );
  }
}
