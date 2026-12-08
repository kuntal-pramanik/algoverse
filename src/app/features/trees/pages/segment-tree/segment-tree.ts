import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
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
    this.store.query(e.values['l'] ?? '', e.values['r'] ?? '');
  }

  protected onUpdate(e: OpEvent): void {
    this.store.update(e.values['i'] ?? '', e.values['v'] ?? '');
  }

  protected onBuild(e: OpEvent): void {
    if (e.id === 'build') this.store.build(e.values['list'] ?? '');
    else if (e.id === 'rebuild') this.store.rebuild();
    else this.store.reset();
  }
}
