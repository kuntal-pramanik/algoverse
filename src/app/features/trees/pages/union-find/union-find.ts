import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { UF_MAX, UF_MIN, UnionFindStore } from '../../state/union-find-store';

@Component({
  selector: 'union-find-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps],
  providers: [UnionFindStore],
  templateUrl: './union-find.html',
  styleUrl: './union-find.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnionFindPage {
  protected readonly store = inject(UnionFindStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      union: (a, b) => this.store.union(a ?? '', b ?? ''),
      find: (a) => this.store.find(a ?? ''),
      resize: (n) => this.store.resize(n ?? ''),
      reset: () => this.store.reset(),
    },
    { fresh: ['resize', 'reset'] },
  );

  protected readonly unionFields = computed<OpField[]>(() => [
    { key: 'a', label: `Element a (0–${this.store.n() - 1})`, initial: '3', mono: true },
    { key: 'b', label: `Element b (0–${this.store.n() - 1})`, initial: '9', mono: true },
  ]);
  protected readonly unionOps: OpAction[] = [
    { id: 'union', label: 'Union(a, b)', primary: true, needs: ['a', 'b'] },
    { id: 'find', label: 'Find(a)', needs: ['a'] },
  ];
  protected readonly sizeField: OpField[] = [
    {
      key: 'n',
      label: `Start over with n singletons (${UF_MIN}–${UF_MAX})`,
      initial: '8',
      mono: true,
      wide: true,
    },
  ];
  protected readonly sizeOps: OpAction[] = [
    { id: 'resize', label: 'New sets', primary: true, needs: ['n'] },
    { id: 'reset', label: 'Reset example' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'pivot', label: 'Root (representative)' },
    { state: 'active', label: 'Current' },
    { state: 'visited', label: 'Path to root' },
    { state: 'compare', label: 'Comparing ranks' },
    { state: 'new', label: 'Re-parented' },
    { state: 'found', label: 'Root found' },
  ];

  protected onOp(e: OpEvent): void {
    const a = e.values['a'] ?? '';
    if (e.id === 'union') this.ops.run('union', a, e.values['b'] ?? '');
    else this.ops.run('find', a);
  }

  protected onSize(e: OpEvent): void {
    this.ops.run(e.id, ...(e.id === 'resize' ? [e.values['n'] ?? ''] : []));
  }
}
