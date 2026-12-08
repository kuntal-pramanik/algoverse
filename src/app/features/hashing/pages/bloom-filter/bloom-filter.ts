import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { BLOOM_DEFAULTS, BLOOM_LIMITS } from '../../services/bloom-engine';
import { BloomStore } from '../../state/cache-stores';

@Component({
  selector: 'bloom-filter-page',
  imports: [VisualizerTemplate, ArrayCells],
  providers: [BloomStore],
  templateUrl: './bloom-filter.html',
  styleUrl: './bloom-filter.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BloomFilterPage {
  protected readonly store = inject(BloomStore);
  protected readonly limits = BLOOM_LIMITS;
  protected readonly wordText = signal('cow');
  protected readonly mText = signal(String(BLOOM_DEFAULTS.m));
  protected readonly kText = signal(String(BLOOM_DEFAULTS.k));

  protected readonly legend: LegendItem[] = [
    { state: 'new', label: 'Bit switched on' },
    { state: 'compare', label: 'Already 1 (shared)' },
    { state: 'found', label: 'Checked: 1' },
    { state: 'removed', label: 'Checked: 0 → definitely not' },
    { state: 'visited', label: 'Bit is 1' },
  ];

  protected percent(x: number): string {
    return (x * 100).toFixed(1) + '%';
  }
}
