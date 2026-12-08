import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { OpLogEntry } from '../../state/operation-store';

/** Recent operations panel for the side column. */
@Component({
  selector: 'op-log',
  templateUrl: './op-log.html',
  styleUrl: './op-log.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpLog {
  readonly entries = input.required<readonly OpLogEntry[]>();
}
