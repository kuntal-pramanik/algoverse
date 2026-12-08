import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Snack, SnackbarService } from '../../core/services/snackbar';

/** Renders the toast queue (bottom-centre, glass cards). */
@Component({
  selector: 'snackbar-host',
  templateUrl: './snackbar-host.html',
  styleUrl: './snackbar-host.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SnackbarHost {
  protected readonly snackbar = inject(SnackbarService);

  protected runAction(snack: Snack): void {
    snack.action?.run();
    this.snackbar.dismiss(snack.id);
  }
}
