import { ChangeDetectionStrategy, Component, inject, linkedSignal, signal } from '@angular/core';
import { HASH_PRIME_SIZES } from '../../../../data/mocks/hashing';
import { OpHistory } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { freshSeed } from '../../../../shared/random/seeded-random';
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
  /** Runs operations and remembers them, so "Copy link" can recreate this exact structure. */
  protected readonly ops = new OpHistory(
    {
      mode: (m) => {
        const mode = this.modes.find((x) => x.id === m)?.id;
        return mode ? this.store.setMode(mode) : false;
      },
      size: (m) => this.store.setSize(m ?? ''),
      insert: (key) => this.store.insert(key ?? ''),
      search: (key) => this.store.search(key ?? ''),
      remove: (key) => this.store.remove(key ?? ''),
      random: (seed) => this.store.insertRandom(Number(seed)),
      reset: () => this.store.reset(),
      clear: () => this.store.clear(),
    },
    { reads: ['search'], fresh: ['reset', 'clear'], settings: ['mode', 'size'] },
  );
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
    this.error.set(this.ops.run(op, this.key()));
  }

  protected random(): void {
    this.error.set('');
    this.ops.run('random', String(freshSeed()));
  }

  protected resize(m: string | number): void {
    this.error.set(this.ops.run('size', String(m)));
  }
}
