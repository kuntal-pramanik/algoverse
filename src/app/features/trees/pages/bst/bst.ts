import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { freshSeed } from '../../../../shared/random/seeded-random';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { heightOf, inorderKeys, size } from '../../services/binary-tree';
import { BST_SEED } from '../../services/bst-engine';
import { BstStore } from '../../state/bst-store';

@Component({
  selector: 'bst-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps],
  providers: [BstStore],
  templateUrl: './bst.html',
  styleUrl: './bst.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BstPage {
  protected readonly store = inject(BstStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      insert: (key) => this.store.insert(key ?? ''),
      search: (key) => this.store.search(key ?? ''),
      delete: (key) => this.store.remove(key ?? ''),
      min: () => this.store.extreme('min'),
      max: () => this.store.extreme('max'),
      inorder: () => this.store.traverse('inorder'),
      preorder: () => this.store.traverse('preorder'),
      postorder: () => this.store.traverse('postorder'),
      levelorder: () => this.store.traverse('levelorder'),
      build: (list) => this.store.build(list ?? ''),
      random: (seed) => this.store.random(Number(seed)),
      reset: () => this.store.reset(),
      clear: () => this.store.clear(),
    },
    {
      reads: ['search', 'min', 'max', 'inorder', 'preorder', 'postorder', 'levelorder'],
      fresh: ['build', 'random', 'reset', 'clear'],
    },
  );

  protected readonly stats = computed(() => {
    const root = this.store.model().root;
    return { size: size(root), height: heightOf(root), sorted: inorderKeys(root).join(', ') };
  });

  protected readonly keyField: OpField[] = [
    { key: 'key', label: 'Key (0–999)', placeholder: 'e.g. 45', initial: '45', mono: true },
  ];
  protected readonly keyOps: OpAction[] = [
    { id: 'insert', label: 'Insert', primary: true, needs: ['key'] },
    { id: 'search', label: 'Search', needs: ['key'] },
    { id: 'delete', label: 'Delete', needs: ['key'] },
    { id: 'min', label: 'Min' },
    { id: 'max', label: 'Max' },
  ];
  protected readonly traversals: OpAction[] = [
    { id: 'inorder', label: 'In-order', primary: true },
    { id: 'preorder', label: 'Pre-order' },
    { id: 'postorder', label: 'Post-order' },
    { id: 'levelorder', label: 'Level-order (BFS)' },
  ];
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Your own keys – inserted left to right',
      initial: BST_SEED.join(', '),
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
    { state: 'visited', label: 'Path taken' },
    { state: 'new', label: 'Inserted / replaced' },
    { state: 'found', label: 'Found / visited' },
    { state: 'swap', label: 'Target' },
    { state: 'removed', label: 'Removed' },
  ];

  protected onOp(e: OpEvent): void {
    const usesKey = ['insert', 'search', 'delete'].includes(e.id);
    this.ops.run(e.id, ...(usesKey ? [e.values['key'] ?? ''] : []));
  }

  protected onBuild(e: OpEvent): void {
    if (e.id === 'build') this.ops.run('build', e.values['list'] ?? '');
    else if (e.id === 'random') this.ops.run('random', String(freshSeed()));
    else this.ops.run(e.id);
  }
}
