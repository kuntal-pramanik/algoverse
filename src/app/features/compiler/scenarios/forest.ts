import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { GraphPanel, graphPanel, treePanel } from '../../../ui/scene-view/scene';

/** A node of a parse tree or a syntax tree. */
export interface TreeNode {
  readonly id: number | string;
  readonly label: string;
  readonly kids: readonly TreeNode[];
  /** Small text under the node (a value, a type). */
  readonly sub?: string;
}

/** Several trees side by side (a parser's stack of finished pieces); one tree is drawn as usual. */
export function forestPanel(
  label: string,
  roots: readonly TreeNode[],
  stateOf: (n: TreeNode) => VisualState | undefined = () => undefined,
  options: { xGap?: number; yGap?: number; radius?: number } = {},
): GraphPanel {
  const nodes: GraphNodeDatum[] = [];
  const edges: GraphEdgeDatum[] = [];
  let offset = 0;
  for (const root of roots) {
    const p = treePanel(
      label,
      root,
      (n) => n.kids,
      (n) => ({
        id: n.id,
        label: n.label,
        sub: n.sub,
        state: stateOf(n) ?? (n.kids.length ? 'default' : 'visited'),
        shape: n.label.length > 2 ? 'rect' : 'circle',
        width: Math.max(40, n.label.length * 9 + 16),
      }),
      { xGap: options.xGap ?? 50, yGap: options.yGap ?? 64 },
    );
    const xs = p.nodes.map((n) => n.x);
    const shift = offset - Math.min(...xs);
    nodes.push(...p.nodes.map((n) => ({ ...n, x: n.x + shift })));
    edges.push(...p.edges);
    offset = Math.max(...xs) + shift + (options.xGap ?? 50) * 1.6;
  }
  return graphPanel(label, nodes, edges, options.radius ?? 17);
}

/** Every node of a tree, parents first. */
export function preorder(n: TreeNode): TreeNode[] {
  return [n, ...n.kids.flatMap(preorder)];
}

/** The tree cut down to the nodes in `keep` (a node is kept only with its parent). */
export function pruned(n: TreeNode, keep: ReadonlySet<TreeNode['id']>): TreeNode {
  return { ...n, kids: n.kids.filter((k) => keep.has(k.id)).map((k) => pruned(k, keep)) };
}

/** The leaves from left to right. */
export const leaves = (n: TreeNode): string[] =>
  n.kids.length ? n.kids.flatMap(leaves) : [n.label];
