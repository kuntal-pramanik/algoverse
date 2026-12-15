import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { HanoiBoard } from '../../components/hanoi-board/hanoi-board';
import { PSEUDOCODE } from '../../services/backtracking-engine';
import { HANOI_MAX, HanoiStore } from '../../state/hanoi-store';

@Component({
  selector: 'hanoi-page',
  imports: [VisualizerTemplate, HanoiBoard],
  providers: [HanoiStore],
  templateUrl: './hanoi.html',
  styleUrl: './hanoi.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HanoiPage {
  protected readonly store = inject(HanoiStore);
  protected readonly share = computed(() => ({ disks: this.store.disks() }));
  protected readonly code = PSEUDOCODE.hanoi;
  protected readonly max = HANOI_MAX;
  protected readonly text = linkedSignal(() => String(this.store.disks()));
  protected readonly error = signal('');
  protected readonly total = computed(() => 2 ** this.store.disks() - 1);

  constructor() {
    restoreShared((p) => {
      if (p['disks']) this.error.set(this.store.setDisks(p['disks']) ?? '');
    });
  }

  protected solve(): void {
    this.error.set(this.store.setDisks(this.text()) ?? '');
  }
}
