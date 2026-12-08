import { VisualState } from '../../../shared/visual/visual-state';
import { Frame } from '../../../shared/player/frame';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';

/** A labelled array row drawn under the tree (output order, heap array, parent[]…). */
export interface CellRow {
  readonly label: string;
  readonly cells: readonly CellDatum[];
  readonly pointers?: readonly CellPointer[];
}

/** Snapshot drawn by every tree page. */
export interface TreeState {
  readonly nodes: readonly GraphNodeDatum[];
  readonly edges: readonly GraphEdgeDatum[];
  readonly rows?: readonly CellRow[];
}

/** Result of one operation: frames to play, the new model and the pseudocode used. */
export interface OpResult<M> {
  readonly frames: Frame<TreeState>[];
  readonly model: M;
  readonly code: readonly string[];
  /** False when the operation was rejected (duplicate, not found…). */
  readonly ok: boolean;
}

/** Binary tree node shared by BST / AVL / Red-Black engines. */
export interface BNode {
  readonly id: number;
  key: number;
  left: BNode | null;
  right: BNode | null;
  height: number;
  color?: 'red' | 'black';
  parent?: BNode | null;
}

export interface TreeModel {
  readonly root: BNode | null;
  readonly nextId: number;
}

export type Traversal = 'inorder' | 'preorder' | 'postorder' | 'levelorder';

export interface HeapItem {
  readonly id: number;
  readonly value: number;
}

export type HeapKind = 'min' | 'max';

export interface HeapModel {
  readonly items: readonly HeapItem[];
  readonly kind: HeapKind;
  readonly nextId: number;
}

export interface TrieNode {
  readonly id: number;
  readonly ch: string;
  end: boolean;
  children: TrieNode[];
}

export interface TrieModel {
  readonly root: TrieNode;
  readonly nextId: number;
}

export interface SegmentModel {
  readonly values: readonly number[];
  /** 1-indexed heap-shaped storage; tree[1] covers the whole array. */
  readonly tree: readonly number[];
}

export interface UnionFindModel {
  readonly parent: readonly number[];
  readonly rank: readonly number[];
}

// ── Fenwick tree ────────────────────────────────────────────────
export interface FenwickModel {
  /** 1-indexed values: values[0] is unused (always 0). */
  readonly values: readonly number[];
  /** 1-indexed BIT storage: bit[i] = sum of a[i − lowbit(i) + 1 .. i]. */
  readonly bit: readonly number[];
}

// ── B-tree ──────────────────────────────────────────────────────
export interface BTNode {
  readonly id: number;
  keys: number[];
  children: BTNode[];
}

export interface BTreeModel {
  readonly root: BTNode;
  /** Maximum number of children per node (m); a node holds at most m − 1 keys. */
  readonly order: number;
  readonly nextId: number;
}

/** Positioned multi-key node for the B-tree canvas. */
export interface BTreeNodeView {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly keys: readonly number[];
  readonly state?: VisualState;
  /** Index of a key to highlight inside the node. */
  readonly hotKey?: number;
}

export interface BTreeState {
  readonly nodes: readonly BTreeNodeView[];
  /** Pre-computed segments: from the gap between parent keys to the child's top. */
  readonly edges: readonly {
    readonly id: string;
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
    readonly active?: boolean;
  }[];
  readonly width: number;
  readonly height: number;
}

// ── LCA ─────────────────────────────────────────────────────────
export type LcaMethod = 'recursive' | 'lifting';
