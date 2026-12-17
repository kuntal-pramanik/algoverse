import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { TRIE_SEED } from '../../services/trie-engine';
import { TrieStore } from '../../state/trie-store';

@Component({
  selector: 'trie-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps],
  providers: [TrieStore],
  templateUrl: './trie.html',
  styleUrl: './trie.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TriePage {
  protected readonly store = inject(TrieStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      insert: (w) => this.store.insert(w ?? ''),
      search: (w) => this.store.search(w ?? ''),
      prefix: (w) => this.store.prefix(w ?? ''),
      delete: (w) => this.store.remove(w ?? ''),
      build: (list) => this.store.build(list ?? ''),
      reset: () => this.store.reset(),
    },
    { reads: ['search', 'prefix'], fresh: ['build', 'reset'] },
  );

  protected readonly wordField: OpField[] = [
    {
      key: 'w',
      label: 'Word / prefix (a–z)',
      placeholder: 'e.g. team',
      initial: 'team',
      mono: true,
    },
  ];
  protected readonly wordOps: OpAction[] = [
    { id: 'insert', label: 'Insert', primary: true, needs: ['w'] },
    { id: 'search', label: 'Search', needs: ['w'] },
    { id: 'prefix', label: 'Starts with…', needs: ['w'] },
    { id: 'delete', label: 'Delete', needs: ['w'] },
  ];
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Your own words (comma separated)',
      initial: TRIE_SEED.join(', '),
      wide: true,
      mono: true,
    },
  ];
  protected readonly buildOps: OpAction[] = [
    { id: 'build', label: 'Build trie', primary: true, needs: ['list'] },
    { id: 'reset', label: 'Reset' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Current letter' },
    { state: 'visited', label: 'Path so far' },
    { state: 'new', label: 'New node' },
    { state: 'sorted', label: 'End of a word' },
    { state: 'found', label: 'Match' },
    { state: 'removed', label: 'Missing / removed' },
  ];

  protected onOp(e: OpEvent): void {
    this.ops.run(e.id, e.values['w'] ?? '');
  }

  protected onBuild(e: OpEvent): void {
    this.ops.run(e.id, ...(e.id === 'build' ? [e.values['list'] ?? ''] : []));
  }
}
