import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, afterNextRender, inject, output } from '@angular/core';
import { ClockService } from '../../core/services/clock';
import { SnackbarService } from '../../core/services/snackbar';
import { ThemeService } from '../../core/services/theme';
import { Tooltip } from '../../ui/tooltip/tooltip';
import { DisplayMenu } from '../display-menu/display-menu';
import { GithubMenu } from '../github-menu/github-menu';

/** Sticky top bar: menu (mobile), search trigger, live date & time, GitHub link, display options, theme. */
@Component({
  selector: 'topbar',
  imports: [Tooltip, DatePipe, DisplayMenu, GithubMenu],
  templateUrl: './topbar.html',
  styleUrl: './topbar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Topbar {
  protected readonly theme = inject(ThemeService);
  readonly menu = output<void>();
  readonly openSearch = output<void>();
  readonly shortcuts = output<void>();
  private readonly snackbar = inject(SnackbarService);
  protected readonly clock = inject(ClockService);

  constructor() {
    // browser only: the prerendered page never contains a stale build-time timestamp
    afterNextRender(() => this.clock.start());
  }

  protected toggleTheme(): void {
    this.theme.toggle();
    this.snackbar.show(this.theme.theme() === 'dark' ? 'Dark theme on' : 'Light theme on', {
      duration: 1800,
    });
  }
}
