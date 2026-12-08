import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { RB_SEED } from '../../services/red-black-engine';
import { RedBlackStore } from '../../state/red-black-store';

@Component({
  selector: 'red-black-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps],
  providers: [RedBlackStore],
  templateUrl: './red-black.html',
  styleUrl: './red-black.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RedBlackPage {
  protected readonly store = inject(RedBlackStore);

  protected readonly keyField: OpField[] = [
    { key: 'key', label: 'Key (0–999)', placeholder: 'e.g. 35', initial: '35', mono: true },
  ];
  protected readonly keyOps: OpAction[] = [
    { id: 'insert', label: 'Insert', primary: true, needs: ['key'] },
    { id: 'search', label: 'Search', needs: ['key'] },
  ];
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Your own keys – inserted left to right',
      initial: RB_SEED.join(', '),
      wide: true,
      mono: true,
    },
  ];
  protected readonly buildOps: OpAction[] = [
    { id: 'build', label: 'Build tree', primary: true, needs: ['list'] },
    { id: 'random', label: 'Random' },
    { id: 'reset', label: 'Reset' },
    { id: 'clear', label: 'Clear' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'swap', label: 'Red–red conflict' },
    { state: 'compare', label: 'Uncle / comparing' },
    { state: 'pivot', label: 'Rotation pivot' },
    { state: 'found', label: 'Recoloured / fixed' },
    { state: 'new', label: 'New red node' },
  ];

  protected onOp(e: OpEvent): void {
    const v = e.values['key'] ?? '';
    if (e.id === 'insert') this.store.insert(v);
    else this.store.search(v);
  }

  protected onBuild(e: OpEvent): void {
    if (e.id === 'build') this.store.build(e.values['list'] ?? '');
    else if (e.id === 'random') this.store.random();
    else if (e.id === 'reset') this.store.reset();
    else this.store.clear();
  }
}
