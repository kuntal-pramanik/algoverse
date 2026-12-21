import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { freshSeed } from '../../../../shared/random/seeded-random';
import { LegendItem } from '../../../../shared/visual/visual-state';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { HeapKind } from '../../models/tree';
import { HEAP_SEED } from '../../services/heap-engine';
import { HeapStore } from '../../state/heap-store';

@Component({
  selector: 'heap-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps, SegmentedControl],
  providers: [HeapStore],
  templateUrl: './heap.html',
  styleUrl: './heap.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeapPage {
  protected readonly store = inject(HeapStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      kind: (k) => (k === 'min' || k === 'max' ? this.store.setKind(k) : false),
      insert: (v) => this.store.insert(v ?? ''),
      extract: () => this.store.extract(),
      build: (list) => this.store.build(list ?? ''),
      random: (seed) => this.store.random(Number(seed)),
      reset: () => this.store.reset(),
    },
    { fresh: ['build', 'random', 'reset'], settings: ['kind'] },
  );

  protected readonly kinds: SegmentOption<HeapKind>[] = [
    { id: 'min', label: 'Min-heap' },
    { id: 'max', label: 'Max-heap' },
  ];
  protected readonly top = computed(() => this.store.model().items[0]?.value);

  protected readonly valueField: OpField[] = [
    { key: 'v', label: 'Value', placeholder: 'e.g. 3', initial: '3', mono: true },
  ];
  protected readonly valueOps = computed<OpAction[]>(() => [
    { id: 'insert', label: 'Insert', primary: true, needs: ['v'] },
    { id: 'extract', label: `Extract ${this.store.kind()}`, title: 'Remove the root' },
  ]);
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Your own array – heapify it bottom-up',
      initial: HEAP_SEED.join(', '),
      wide: true,
      mono: true,
    },
  ];
  protected readonly buildOps: OpAction[] = [
    { id: 'build', label: 'Build heap', primary: true, needs: ['list'] },
    { id: 'random', label: 'Random' },
    { id: 'reset', label: 'Reset' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'compare', label: 'Comparing' },
    { state: 'swap', label: 'Swapping' },
    { state: 'active', label: 'Current index i' },
    { state: 'new', label: 'Inserted / moved' },
    { state: 'removed', label: 'Removed root' },
    { state: 'found', label: 'Settled' },
  ];

  protected onOp(e: OpEvent): void {
    this.ops.run(e.id, ...(e.id === 'insert' ? [e.values['v'] ?? ''] : []));
  }

  protected onBuild(e: OpEvent): void {
    if (e.id === 'build') this.ops.run('build', e.values['list'] ?? '');
    else if (e.id === 'random') this.ops.run('random', String(freshSeed()));
    else this.ops.run(e.id);
  }
}
