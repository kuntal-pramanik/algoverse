import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { ThemeService } from '../../core/services/theme';
import { Tooltip } from '../../ui/tooltip/tooltip';

/** Top-bar menu with the viewing aids: contrast, colour-blind safe colours, shortcut list. */
@Component({
  selector: 'display-menu',
  imports: [Tooltip],
  templateUrl: './display-menu.html',
  styleUrl: './display-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onOutside($event)',
    '(keydown.escape)': 'open.set(false)',
  },
})
export class DisplayMenu {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly theme = inject(ThemeService);
  readonly shortcuts = output<void>();
  protected readonly open = signal(false);

  protected onOutside(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  protected showShortcuts(): void {
    this.open.set(false);
    this.shortcuts.emit();
  }
}
