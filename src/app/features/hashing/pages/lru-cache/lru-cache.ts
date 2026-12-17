import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { GraphCanvas } from '../../../../ui/graph-canvas/graph-canvas';
import { LRU_MAX_CAPACITY } from '../../services/lru-engine';
import { LruStore } from '../../state/cache-stores';

@Component({
  selector: 'lru-cache-page',
  imports: [VisualizerTemplate, GraphCanvas, ArrayCells],
  providers: [LruStore],
  templateUrl: './lru-cache.html',
  styleUrl: './lru-cache.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LruCachePage {
  protected readonly store = inject(LruStore);
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      get: (key) => this.store.get(key ?? ''),
      put: (key, value) => this.store.put(key ?? '', value ?? ''),
      capacity: (n) => this.store.setCapacity(n ?? ''),
    },
    { fresh: ['capacity'] },
  );
  protected readonly maxCapacity = LRU_MAX_CAPACITY;
  protected readonly keyText = signal('2');
  protected readonly valueText = signal('99');
  protected readonly capacityText = signal('3');

  protected readonly legend: LegendItem[] = [
    { state: 'found', label: 'Hit / found in map' },
    { state: 'swap', label: 'Unlinked' },
    { state: 'new', label: 'Moved to front / new' },
    { state: 'removed', label: 'Evicted (least recent)' },
  ];

  protected get(): void {
    this.ops.run('get', this.keyText());
  }

  protected put(): void {
    this.ops.run('put', this.keyText(), this.valueText());
  }

  protected capacity(): void {
    this.ops.run('capacity', this.capacityText());
  }
}
