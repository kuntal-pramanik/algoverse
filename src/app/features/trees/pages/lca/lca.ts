import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { LcaMethod } from '../../models/tree';
import { LCA_SEED } from '../../services/lca-engine';
import { LcaStore } from '../../state/lca-store';

@Component({
  selector: 'lca-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps, SegmentedControl],
  providers: [LcaStore],
  templateUrl: './lca.html',
  styleUrl: './lca.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LcaPage {
  protected readonly store = inject(LcaStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      method: (m) => (m === 'recursive' || m === 'lifting' ? this.store.setMethod(m) : false),
      query: (a, b) => this.store.query(a ?? '', b ?? ''),
      build: (list) => this.store.build(list ?? ''),
    },
    { fresh: ['build'], settings: ['method'] },
  );

  protected readonly methods: SegmentOption<LcaMethod>[] = [
    { id: 'recursive', label: 'Recursive' },
    { id: 'lifting', label: 'Binary lifting' },
  ];
  protected readonly queryFields: OpField[] = [
    { key: 'a', label: 'Node a', initial: '33', mono: true },
    { key: 'b', label: 'Node b', initial: '55', mono: true },
  ];
  protected readonly queryOps: OpAction[] = [
    { id: 'lca', label: 'Find LCA', primary: true, needs: ['a', 'b'] },
  ];
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Your own tree (keys inserted as a BST, up to 20)',
      initial: LCA_SEED.join(', '),
      wide: true,
      mono: true,
    },
  ];
  protected readonly buildOps: OpAction[] = [
    { id: 'build', label: 'Build tree', primary: true, needs: ['list'] },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'pivot', label: 'Query nodes a, b' },
    { state: 'active', label: 'Being explored' },
    { state: 'found', label: 'Target found' },
    { state: 'compare', label: 'Current a / b' },
    { state: 'path', label: 'LCA' },
  ];

  protected onQuery(e: OpEvent): void {
    this.ops.run('query', e.values['a'] ?? '', e.values['b'] ?? '');
  }

  protected onBuild(e: OpEvent): void {
    this.ops.run('build', e.values['list'] ?? '');
  }
}
