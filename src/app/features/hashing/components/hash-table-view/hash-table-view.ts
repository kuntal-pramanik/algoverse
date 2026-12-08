import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HashState } from '../../models/hashing';

/** Buckets as a vertical column of slots; chaining shows each chain as linked nodes. */
@Component({
  selector: 'hash-table-view',
  templateUrl: './hash-table-view.html',
  styleUrl: './hash-table-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HashTableView {
  readonly state = input.required<HashState>();
  protected readonly chaining = computed(() => this.state().mode === 'chaining');
  protected readonly twoCols = computed(() => this.state().m > 13);
}
