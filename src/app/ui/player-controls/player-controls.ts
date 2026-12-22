import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MARKER_LABELS, TimelineMarker } from '../../shared/player/markers';
import { PlaybackControls, SPEED_OPTIONS } from '../../shared/player/step-player';
import { Select, SelectOption } from '../select/select';
import { Tooltip } from '../tooltip/tooltip';

/** A step the learner pinned, drawn as a flag on the timeline. `index` counts from 0. */
export interface TimelinePin {
  readonly index: number;
  readonly text: string;
}

/** Transport bar: first / prev / play-pause / next / last, scrubber and speed. */
@Component({
  selector: 'player-controls',
  imports: [Tooltip, Select],
  templateUrl: './player-controls.html',
  styleUrl: './player-controls.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerControls {
  readonly player = input.required<PlaybackControls>();
  /** Steps worth jumping to, drawn as ticks above the scrubber. */
  readonly markers = input<readonly TimelineMarker[]>([]);
  /** Bookmarked steps, drawn as flags below the scrubber. */
  readonly pins = input<readonly TimelinePin[]>([]);

  protected readonly ticks = computed(() => {
    const last = Math.max(1, this.player().total() - 1);
    return this.markers().map((m) => ({
      ...m,
      at: m.index / last,
      text: `Step ${m.index + 1}: ${MARKER_LABELS[m.kind].toLowerCase()}`,
    }));
  });

  protected readonly flags = computed(() => {
    const last = Math.max(1, this.player().total() - 1);
    return this.pins()
      .filter((p) => p.index < this.player().total())
      .map((p) => ({
        ...p,
        at: p.index / last,
        label: `Bookmark, step ${p.index + 1}${p.text ? ': ' + p.text : ''}`,
      }));
  });

  protected readonly speedOptions: SelectOption<number>[] = SPEED_OPTIONS.map((s) => ({
    value: s,
    label: `${s}×`,
  }));

  protected onScrub(event: Event): void {
    this.player().seek(Number((event.target as HTMLInputElement).value));
  }

  protected onSpeed(speed: number | undefined): void {
    if (speed) this.player().setSpeed(speed);
  }
}
