import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
    const w = e.values['w'] ?? '';
    if (e.id === 'insert') this.store.insert(w);
    else if (e.id === 'search') this.store.search(w);
    else if (e.id === 'prefix') this.store.prefix(w);
    else this.store.remove(w);
  }

  protected onBuild(e: OpEvent): void {
    if (e.id === 'build') this.store.build(e.values['list'] ?? '');
    else this.store.reset();
  }
}
