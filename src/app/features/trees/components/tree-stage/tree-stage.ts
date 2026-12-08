import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import { TreeState } from '../../models/tree';

/** Draws a tree snapshot plus any array rows (output order, heap array, parent[]…). */
@Component({
  selector: 'tree-stage',
  imports: [GraphCanvas, ArrayCells],
  templateUrl: './tree-stage.html',
  styleUrl: './tree-stage.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TreeStage {
  readonly state = input.required<TreeState>();
  readonly radius = input(21);
  readonly minHeight = input(280);
  readonly cellSize = input(44);
  readonly emptyText = input('The structure is empty – add something below.');
}
