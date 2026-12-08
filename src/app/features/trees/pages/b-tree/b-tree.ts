import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { BTreeView } from '../../components/btree-view/btree-view';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { BTREE_SEED } from '../../services/b-tree-engine';
import { BTreeStore } from '../../state/b-tree-store';

type OrderId = '3' | '4' | '5';

@Component({
  selector: 'b-tree-page',
  imports: [VisualizerTemplate, BTreeView, TreeOps, SegmentedControl],
  providers: [BTreeStore],
  templateUrl: './b-tree.html',
  styleUrl: './b-tree.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BTreePage {
  protected readonly store = inject(BTreeStore);

  protected readonly orders: SegmentOption<OrderId>[] = [
    { id: '3', label: 'Order 3 (2-3 tree)' },
    { id: '4', label: 'Order 4 (2-3-4 tree)' },
    { id: '5', label: 'Order 5' },
  ];
  protected readonly orderId = computed(() => String(this.store.order()) as OrderId);
  protected readonly keyFields: OpField[] = [{ key: 'k', label: 'Key', initial: '15', mono: true }];
  protected readonly keyOps: OpAction[] = [
    { id: 'insert', label: 'Insert', primary: true, needs: ['k'] },
    { id: 'search', label: 'Search', needs: ['k'] },
  ];
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Build from keys (inserted left → right)',
      initial: BTREE_SEED.join(', '),
      wide: true,
      mono: true,
    },
  ];
  protected readonly buildOps: OpAction[] = [
    { id: 'build', label: 'Build', primary: true, needs: ['list'] },
    { id: 'reset', label: 'Empty tree' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Current node' },
    { state: 'new', label: 'Changed / created' },
    { state: 'swap', label: 'Overflowing – will split' },
    { state: 'found', label: 'Found' },
    { state: 'removed', label: 'Not found / duplicate' },
  ];

  protected setOrder(id: OrderId): void {
    this.store.setOrder(Number(id));
  }

  protected onKey(e: OpEvent): void {
    if (e.id === 'insert') this.store.insert(e.values['k'] ?? '');
    else this.store.search(e.values['k'] ?? '');
  }

  protected onBuild(e: OpEvent): void {
    if (e.id === 'build') this.store.build(e.values['list'] ?? '');
    else this.store.reset();
  }
}
