import { ChangeDetectionStrategy, Component, inject, signal, computed } from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import { OpLog } from '../../components/op-log/op-log';
import { listField } from '../../models/form';
import { CYCLE_MAX } from '../../services/list-algorithms-engine';
import { CycleStore } from '../../state/list-algorithms-stores';

@Component({
  selector: 'cycle-detection-page',
  imports: [VisualizerTemplate, GraphCanvas, OpLog],
  providers: [CycleStore],
  templateUrl: './cycle-detection.html',
  styleUrl: './cycle-detection.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CycleDetectionPage {
  protected readonly store = inject(CycleStore);
  protected readonly share = computed(() => {
    const { values, loopAt } = this.store.model();
    return { list: values.join(','), loop: loopAt };
  });
  protected readonly max = CYCLE_MAX;
  protected readonly listText = signal('3, 8, 1, 9, 4, 7, 2, 6');
  protected readonly loopText = signal('3');
  protected readonly error = signal('');

  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'slow / p' },
    { state: 'compare', label: 'fast / q' },
    { state: 'found', label: 'Meeting point / loop start' },
    { state: 'path', label: 'Nodes inside the loop' },
    { state: 'pivot', label: 'Back-edge (tail → loop entry)' },
  ];

  constructor() {
    restoreShared((p) => {
      if (p['list'] === undefined) return;
      this.listText.set(p['list']);
      this.loopText.set(p['loop'] ?? '');
      this.load();
    });
  }

  protected load(): void {
    const { values, error } = listField(this.listText(), CYCLE_MAX);
    if (error) return this.error.set(error);
    if (values.length < 2) return this.error.set('Enter at least 2 values, e.g. 3, 8, 1, 9, 4.');
    const t = this.loopText().trim();
    let loopAt = -1;
    if (t && t !== '-1' && t.toLowerCase() !== 'none') {
      if (!/^\d+$/.test(t) || Number(t) >= values.length) {
        return this.error.set(
          `The loop entry must be an index from 0 to ${values.length - 1}, or empty / −1 for no cycle.`,
        );
      }
      loopAt = Number(t);
    }
    this.error.set('');
    this.store.load(values, loopAt);
  }

  protected preset(loopAt: number): void {
    this.loopText.set(loopAt < 0 ? '' : String(loopAt));
    this.load();
  }
}
