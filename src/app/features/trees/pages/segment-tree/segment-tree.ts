import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { SEG_SEED } from '../../services/segment-tree-engine';
import { SegmentTreeStore } from '../../state/segment-tree-store';

@Component({
  selector: 'segment-tree-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps],
  providers: [SegmentTreeStore],
  templateUrl: './segment-tree.html',
  styleUrl: './segment-tree.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SegmentTreePage {
  protected readonly store = inject(SegmentTreeStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      query: (l, r) => this.store.query(l ?? '', r ?? ''),
      update: (i, v) => this.store.update(i ?? '', v ?? ''),
      build: (list) => this.store.build(list ?? ''),
      rebuild: () => this.store.rebuild(),
      reset: () => this.store.reset(),
    },
    { reads: ['query', 'rebuild'], fresh: ['build', 'reset'] },
  );

  protected readonly queryFields = computed<OpField[]>(() => [
    { key: 'l', label: `Left index (0–${this.store.n() - 1})`, initial: '2', mono: true },
    { key: 'r', label: `Right index (0–${this.store.n() - 1})`, initial: '6', mono: true },
  ]);
  protected readonly queryOps: OpAction[] = [
    { id: 'query', label: 'Range sum', primary: true, needs: ['l', 'r'] },
  ];
  protected readonly updateFields: OpField[] = [
    { key: 'i', label: 'Index', initial: '3', mono: true },
    { key: 'v', label: 'New value', initial: '10', mono: true },
  ];
  protected readonly updateOps: OpAction[] = [
    { id: 'update', label: 'Update a[i]', primary: true, needs: ['i', 'v'] },
  ];
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Your own array (2–16 numbers)',
      initial: SEG_SEED.join(', '),
      wide: true,
      mono: true,
    },
  ];
  protected readonly buildOps: OpAction[] = [
    { id: 'build', label: 'Build tree', primary: true, needs: ['list'] },
    { id: 'rebuild', label: 'Replay build' },
    { id: 'reset', label: 'Reset' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'found', label: 'Total overlap (use sum)' },
    { state: 'active', label: 'Partial overlap (split)' },
    { state: 'muted', label: 'No overlap (skip)' },
    { state: 'new', label: 'Updated leaf / built' },
    { state: 'visited', label: 'Done' },
  ];

  protected onQuery(e: OpEvent): void {
    this.ops.run('query', e.values['l'] ?? '', e.values['r'] ?? '');
  }

  protected onUpdate(e: OpEvent): void {
    this.ops.run('update', e.values['i'] ?? '', e.values['v'] ?? '');
  }

  protected onBuild(e: OpEvent): void {
    this.ops.run(e.id, ...(e.id === 'build' ? [e.values['list'] ?? ''] : []));
  }
}
