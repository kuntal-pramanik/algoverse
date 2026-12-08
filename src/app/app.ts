import { ChangeDetectionStrategy, Component, afterNextRender, inject } from '@angular/core';
import { LayoutPrefs } from './core/services/layout-prefs';
import { ProgressService } from './core/services/progress';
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
    afterNextRender(() => {
      theme.init();
      progress.init();
      prefs.init();
    });
  }
}
