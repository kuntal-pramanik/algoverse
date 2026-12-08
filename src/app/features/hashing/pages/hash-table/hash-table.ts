import { ChangeDetectionStrategy, Component, inject, linkedSignal, signal } from '@angular/core';
import { HASH_PRIME_SIZES } from '../../../../data/mocks/hashing';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { HashTableView } from '../../components/hash-table-view/hash-table-view';
import { HashMode } from '../../models/hashing';
import { MAX_M, MIN_M, HashingStore } from '../../state/hashing-store';

@Component({
  selector: 'hash-table-page',
  imports: [VisualizerTemplate, SegmentedControl, HashTableView],
  providers: [HashingStore],
  templateUrl: './hash-table.html',
  styleUrl: './hash-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HashTablePage {
  protected readonly store = inject(HashingStore);
  protected readonly primes = HASH_PRIME_SIZES;
  protected readonly minM = MIN_M;
  protected readonly maxM = MAX_M;
  protected readonly key = signal('');
  protected readonly size = linkedSignal(() => String(this.store.m()));
  protected readonly error = signal('');

  protected readonly modes: SegmentOption<HashMode>[] = [
    { id: 'chaining', label: 'Separate chaining' },
    { id: 'linear', label: 'Linear probing' },
    { id: 'quadratic', label: 'Quadratic probing' },
    { id: 'double', label: 'Double hashing' },
  ];

  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Home bucket h(k)' },
    { state: 'compare', label: 'Probing / comparing' },
    { state: 'swap', label: 'Collision' },
    { state: 'new', label: 'Inserted' },
    { state: 'found', label: 'Found' },
    { state: 'removed', label: 'Deleted / miss' },
  ];

  protected run(op: 'insert' | 'search' | 'remove'): void {
    this.error.set(this.store[op](this.key()) ?? '');
  }

  protected random(): void {
    this.error.set('');
    this.store.insertRandom();
  }

  protected resize(m: string | number): void {
    this.error.set(this.store.setSize(m) ?? '');
  }
}
