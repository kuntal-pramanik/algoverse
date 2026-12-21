import { ChangeDetectionStrategy, Component, afterNextRender, inject } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { LayoutPrefs } from './core/services/layout-prefs';
import { LibraryService } from './core/services/library';
import { ProgressService } from './core/services/progress';
import { SnackbarService } from './core/services/snackbar';
import { ThemeService } from './core/services/theme';
import { Shell } from './layout/shell/shell';

@Component({
  selector: 'root',
  imports: [Shell],
  template: '<shell />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  constructor() {
    const theme = inject(ThemeService);
    const progress = inject(ProgressService);
    const prefs = inject(LayoutPrefs);
    const library = inject(LibraryService);
    const snackbar = inject(SnackbarService);
    // installed copies load from the cache: offer a reload once a newer version is ready
    inject(SwUpdate, { optional: true })?.versionUpdates.subscribe((e) => {
      if (e.type === 'VERSION_READY')
        snackbar.show('A new version of AlgoVerse is ready', {
          duration: 15000,
          action: { label: 'Reload', run: () => location.reload() },
        });
    });
    afterNextRender(() => {
      theme.init();
      progress.init();
      prefs.init();
      library.init();
    });
  }
}
