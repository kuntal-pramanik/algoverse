import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { MatrixCell } from '../../../ui/matrix-grid/matrix-grid';

/** Route segment of each math topic (`math/<id>`). */
export type MathTopic = 'sieve' | 'gcd' | 'fast-power' | 'bits' | 'base-conversion';

export const MATH_TOPICS: readonly MathTopic[] = [
  'sieve',
  'gcd',
  'fast-power',
  'bits',
  'base-conversion',
];

export const MATH_LABELS: Record<MathTopic, string> = {
  sieve: 'Sieve',
  gcd: 'GCD & LCM',
  'fast-power': 'Fast power',
  bits: 'Bits',
  'base-conversion': 'Base conversion',
};

export type BitOp =
  'and' | 'or' | 'xor' | 'not' | 'shl' | 'shr' | 'set' | 'clear' | 'toggle' | 'popcount' | 'pow2';

export const BIT_OPS: readonly { id: BitOp; label: string; needs: 'b' | 'k' | 'none' }[] = [
  { id: 'and', label: 'A & B', needs: 'b' },
  { id: 'or', label: 'A | B', needs: 'b' },
  { id: 'xor', label: 'A ^ B', needs: 'b' },
  { id: 'not', label: '~A', needs: 'none' },
  { id: 'shl', label: 'A << k', needs: 'k' },
  { id: 'shr', label: 'A >> k', needs: 'k' },
  { id: 'set', label: 'set bit k', needs: 'k' },
  { id: 'clear', label: 'clear bit k', needs: 'k' },
  { id: 'toggle', label: 'toggle bit k', needs: 'k' },
  { id: 'popcount', label: 'popcount', needs: 'none' },
  { id: 'pow2', label: 'power of 2?', needs: 'none' },
];

/** A labelled row of cells (bits, digits). */
export interface MathRow {
  readonly label: string;
  readonly cells: readonly CellDatum[];
  readonly pointers?: readonly CellPointer[];
}

export interface MathTable {
  readonly columns: readonly string[];
  readonly rows: readonly { readonly cells: readonly string[]; readonly state?: VisualState }[];
}

export interface MathChip {
  readonly label: string;
  readonly value: string;
}

/** Generic snapshot: any mix of number grid, cell rows, step table and result. */
export interface MathState {
  readonly grid?: readonly (readonly MatrixCell[])[];
  readonly rows: readonly MathRow[];
  readonly table?: MathTable;
  readonly chips: readonly MathChip[];
  readonly result?: string;
}
