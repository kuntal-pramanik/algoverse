import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { freshSeed } from '../../../../shared/random/seeded-random';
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
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      insert: (key) => this.store.insert(key ?? ''),
      search: (key) => this.store.search(key ?? ''),
      delete: (key) => this.store.remove(key ?? ''),
      build: (list) => this.store.build(list ?? ''),
      random: (seed) => this.store.random(Number(seed)),
      reset: () => this.store.reset(),
      clear: () => this.store.clear(),
    },
    { reads: ['search'], fresh: ['build', 'random', 'reset', 'clear'] },
  );

  protected readonly keyField: OpField[] = [
    { key: 'key', label: 'Key (0–999)', placeholder: 'e.g. 35', initial: '35', mono: true },
  ];
  protected readonly keyOps: OpAction[] = [
    { id: 'insert', label: 'Insert', primary: true, needs: ['key'] },
    { id: 'search', label: 'Search', needs: ['key'] },
    { id: 'delete', label: 'Delete', needs: ['key'] },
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
    { state: 'swap', label: 'Conflict / short side' },
    { state: 'compare', label: 'Uncle / sibling / comparing' },
    { state: 'pivot', label: 'Rotation pivot' },
    { state: 'found', label: 'Recoloured / fixed' },
    { state: 'new', label: 'New / changed node' },
    { state: 'removed', label: 'Being removed' },
  ];

  protected onOp(e: OpEvent): void {
    this.ops.run(e.id, e.values['key'] ?? '');
  }

  protected onBuild(e: OpEvent): void {
    if (e.id === 'build') this.ops.run('build', e.values['list'] ?? '');
    else if (e.id === 'random') this.ops.run('random', String(freshSeed()));
    else this.ops.run(e.id);
  }
}
