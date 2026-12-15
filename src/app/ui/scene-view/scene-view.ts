import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ArrayCells } from '../array-cells/array-cells';
import { BarChart } from '../bar-chart/bar-chart';
import { GraphCanvas } from '../graph-canvas/graph-canvas';
import { MatrixGrid } from '../matrix-grid/matrix-grid';
import { PlaneView } from '../plane-view/plane-view';
import { SpanChart } from '../span-chart/span-chart';
import { GraphPanel, MatrixPanel, Scene } from './scene';

/** Draws a {@link Scene}: chips followed by labelled panels. */
@Component({
  selector: 'scene-view',
  imports: [ArrayCells, BarChart, GraphCanvas, MatrixGrid, PlaneView, SpanChart],
  templateUrl: './scene-view.html',
  styleUrl: './scene-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SceneView {
  readonly scene = input.required<Scene>();

  /** Wide cells hold text: keep their rows compact instead of square. */
  protected rowHeight(p: MatrixPanel): number {
    return Math.min(40, p.cellSize ?? 44);
  }

  /** Natural drawing width, so small trees are not blown up and wide ones scroll on phones. */
  protected graphWidth(p: GraphPanel): number {
    const xs = p.nodes.map((n) => n.x);
    const radius = p.radius ?? 22;
    const pad = Math.max(2 * radius, ...p.nodes.map((n) => n.width ?? 0)) + 52;
    return Math.max(200, Math.max(...xs) - Math.min(...xs) + pad);
  }
}
