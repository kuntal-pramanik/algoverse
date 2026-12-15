import { ChangeDetectionStrategy, Component, inject, signal, computed } from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import { listField } from '../../models/form';
import { MERGE_MAX } from '../../services/list-algorithms-engine';
import { MergeListsStore } from '../../state/list-algorithms-stores';

@Component({
  selector: 'merge-lists-page',
  imports: [VisualizerTemplate, GraphCanvas],
  providers: [MergeListsStore],
  templateUrl: './merge-lists.html',
  styleUrl: './merge-lists.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MergeListsPage {
  protected readonly store = inject(MergeListsStore);
  protected readonly share = computed(() => ({
    a: this.store.model().a.join(','),
    b: this.store.model().b.join(','),
  }));
  protected readonly max = MERGE_MAX;
  protected readonly aText = signal('1, 4, 7, 9');
  protected readonly bText = signal('2, 3, 8, 10, 12');
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly legend: LegendItem[] = [
    { state: 'compare', label: 'Heads being compared' },
    { state: 'new', label: 'Just linked' },
    { state: 'active', label: 'tail' },
    { state: 'sorted', label: 'In the merged list' },
  ];

  constructor() {
    restoreShared((p) => {
      if (p['a'] === undefined && p['b'] === undefined) return;
      this.aText.set(p['a'] ?? '');
      this.bText.set(p['b'] ?? '');
      this.load();
    });
  }

  protected load(): void {
    const a = listField(this.aText(), MERGE_MAX);
    const b = listField(this.bText(), MERGE_MAX);
    const err = a.error || b.error;
    if (err) return this.error.set(err);
    if (!a.values.length && !b.values.length)
      return this.error.set('Give at least one of the lists some values.');
    this.error.set('');
    const sorted = (x: number[]) => x.every((v, i) => i === 0 || x[i - 1] <= v);
    this.notice.set(
      sorted(a.values) && sorted(b.values)
        ? ''
        : 'Both inputs must be sorted – they were sorted for you first.',
    );
    this.store.load(a.values, b.values);
  }
}
