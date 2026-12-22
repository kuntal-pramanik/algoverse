import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { EmbedService } from '../../core/services/embed';
import { LayoutPrefs } from '../../core/services/layout-prefs';
import { PROJECT } from '../../data/mocks/project';
import { Logo } from '../../ui/logo/logo';
import { CommandPalette } from '../command-palette/command-palette';
import { SnackbarHost } from '../snackbar-host/snackbar-host';
import { ShortcutsDialog } from '../shortcuts-dialog/shortcuts-dialog';
import { Sidebar } from '../sidebar/sidebar';
import { Topbar } from '../topbar/topbar';

const isTyping = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  return !!el?.isContentEditable || ['INPUT', 'TEXTAREA'].includes(el?.tagName ?? '');
};

/** Application frame: sidebar navigation, top bar, routed content and overlays. */
@Component({
  selector: 'shell',
  imports: [RouterOutlet, Logo, Sidebar, Topbar, CommandPalette, ShortcutsDialog, SnackbarHost],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
})
export class Shell {
  protected readonly prefs = inject(LayoutPrefs);
  protected readonly embed = inject(EmbedService);
  protected readonly contributors = PROJECT.contributors;
  protected readonly navOpen = signal(false);
  protected readonly paletteOpen = signal(false);
  protected readonly shortcutsOpen = signal(false);

  protected onKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.paletteOpen.update((o) => !o);
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      this.prefs.toggleSidebar();
    } else if (event.key === '?' && !isTyping(event.target)) {
      event.preventDefault();
      this.paletteOpen.set(false);
      this.shortcutsOpen.set(true);
    } else if (event.key === 'Escape') {
      this.navOpen.set(false);
    }
  }
}
