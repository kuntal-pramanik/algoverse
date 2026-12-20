import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HUFFMAN_PRESETS } from '../../../../data/mocks/greedy';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import { InputPanel } from '../../components/input-panel/input-panel';
import { HUFFMAN_CODE } from '../../services/huffman-engine';
import { HuffmanStore } from '../../state/huffman-store';

@Component({
  selector: 'huffman-page',
  imports: [VisualizerTemplate, InputPanel, GraphCanvas, ArrayCells],
  providers: [HuffmanStore],
  templateUrl: './huffman.html',
  styleUrl: './huffman.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HuffmanPage {
  protected readonly store = inject(HuffmanStore);

  constructor() {
    restoreShared((p) => this.store.restore(p));
  }

  protected readonly code = HUFFMAN_CODE;
  protected readonly presets = HUFFMAN_PRESETS;
  protected readonly legend: LegendItem[] = [
    { state: 'default', label: 'Character leaf' },
    { state: 'compare', label: 'Two smallest' },
    { state: 'new', label: 'New parent' },
    { state: 'path', label: 'Code path' },
    { state: 'found', label: 'Encoded leaf' },
  ];
}
