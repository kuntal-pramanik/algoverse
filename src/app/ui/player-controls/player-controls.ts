import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PlaybackControls, SPEED_OPTIONS } from '../../shared/player/step-player';
import { Select, SelectOption } from '../select/select';
import { Tooltip } from '../tooltip/tooltip';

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
