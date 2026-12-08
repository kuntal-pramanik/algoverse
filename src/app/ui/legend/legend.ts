import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LegendItem } from '../../shared/visual/visual-state';

/** Colour legend for the visual states used on a canvas. */
@Component({
  selector: 'color-legend',
  templateUrl: './legend.html',
  styleUrl: './legend.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Legend {
  readonly items = input.required<readonly LegendItem[]>();
}
