import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { OpAction, OpEvent, OpField, TreeOps } from '../../components/tree-ops/tree-ops';
import { TreeStage } from '../../components/tree-stage/tree-stage';
import { FENWICK_SEED } from '../../services/fenwick-engine';
import { FenwickStore } from '../../state/fenwick-store';

@Component({
  selector: 'fenwick-page',
  imports: [VisualizerTemplate, TreeStage, TreeOps],
  providers: [FenwickStore],
  templateUrl: './fenwick.html',
  styleUrl: './fenwick.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FenwickPage {
  protected readonly store = inject(FenwickStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      prefix: (i) => this.store.prefix(i ?? ''),
      range: (l, r) => this.store.range(l ?? '', r ?? ''),
      update: (i, v) => this.store.update(i ?? '', v ?? ''),
      build: (list) => this.store.build(list ?? ''),
    },
    { reads: ['prefix', 'range'], fresh: ['build'] },
  );

  protected readonly queryFields = computed<OpField[]>(() => [
    { key: 'l', label: `Left (1–${this.store.n()})`, initial: '3', mono: true },
    { key: 'r', label: `Right (1–${this.store.n()})`, initial: '9', mono: true },
  ]);
  protected readonly queryOps: OpAction[] = [
    { id: 'range', label: 'Range sum [l..r]', primary: true, needs: ['l', 'r'] },
    { id: 'prefix', label: 'Prefix sum 1..r', needs: ['r'] },
  ];
  protected readonly updateFields: OpField[] = [
    { key: 'i', label: 'Index', initial: '5', mono: true },
    { key: 'v', label: 'New value', initial: '10', mono: true },
  ];
  protected readonly updateOps: OpAction[] = [
    { id: 'update', label: 'Set a[i]', primary: true, needs: ['i', 'v'] },
  ];
  protected readonly buildField: OpField[] = [
    {
      key: 'list',
      label: 'Your own array (2–16 numbers)',
      initial: FENWICK_SEED.join(', '),
      wide: true,
      mono: true,
    },
  ];
  protected readonly buildOps: OpAction[] = [
    { id: 'build', label: 'Build BIT', primary: true, needs: ['list'] },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'found', label: 'Added to the sum' },
    { state: 'new', label: 'Cell being updated' },
    { state: 'visited', label: 'Already handled' },
    { state: 'compare', label: 'Range being summed' },
  ];

  protected onQuery(e: OpEvent): void {
    const r = e.values['r'] ?? '';
    if (e.id === 'prefix') this.ops.run('prefix', r);
    else this.ops.run('range', e.values['l'] ?? '', r);
  }

  protected onUpdate(e: OpEvent): void {
    this.ops.run('update', e.values['i'] ?? '', e.values['v'] ?? '');
  }

  protected onBuild(e: OpEvent): void {
    this.ops.run('build', e.values['list'] ?? '');
  }
}
