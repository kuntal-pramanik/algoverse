import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { freshSeed } from '../../../../shared/random/seeded-random';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { size } from '../../services/binary-tree';
import { AvlStore } from '../../state/avl-store';

@Component({
  selector: 'avl-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps],
  providers: [AvlStore],
  templateUrl: './avl.html',
  styleUrl: './avl.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvlPage {
  protected readonly store = inject(AvlStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      insert: (key) => this.store.insert(key ?? ''),
      delete: (key) => this.store.remove(key ?? ''),
      build: (list) => this.store.build(list ?? ''),
      random: (seed) => this.store.random(Number(seed)),
      reset: () => this.store.reset(),
      clear: () => this.store.clear(),
    },
    { fresh: ['build', 'random', 'reset', 'clear'] },
  );

  protected readonly stats = computed(() => {
    const root = this.store.model().root;
    const n = size(root);
    return { size: n, height: root?.height ?? 0, ideal: n ? Math.ceil(Math.log2(n + 1)) : 0 };
  });

  protected readonly keyField: OpField[] = [
    { key: 'key', label: 'Key (0–999)', placeholder: 'e.g. 27', initial: '27', mono: true },
  ];
  protected readonly keyOps: OpAction[] = [
    { id: 'insert', label: 'Insert', primary: true, needs: ['key'] },
    { id: 'delete', label: 'Delete', needs: ['key'] },
  ];
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Your own keys – try an ascending run like 1, 2, 3, 4, 5, 6, 7',
      initial: '10, 20, 30, 40, 50, 25',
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
    { state: 'compare', label: 'Comparing' },
    { state: 'active', label: 'Updating height' },
    { state: 'swap', label: 'Unbalanced (|bf| > 1)' },
    { state: 'pivot', label: 'Rotation pivot' },
    { state: 'found', label: 'New subtree root' },
    { state: 'new', label: 'Inserted' },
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
