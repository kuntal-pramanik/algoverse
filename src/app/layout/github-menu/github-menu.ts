import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { PROJECT } from '../../data/mocks/project';
import { Tooltip } from '../../ui/tooltip/tooltip';

/**
 * Top-bar menu about the repository: invites to fork, read and improve the project, names its
 * contributors and links to GitHub. Links only: nothing (such as avatars) is loaded from there.
 */
@Component({
  selector: 'github-menu',
  imports: [Tooltip],
  templateUrl: './github-menu.html',
  styleUrl: './github-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onOutside($event)',
    '(focusout)': 'onFocusOut($event)',
    '(keydown.escape)': 'onEscape()',
  },
})
export class GithubMenu {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');
  protected readonly project = PROJECT;
  protected readonly people = PROJECT.contributors.map((c) => ({
    ...c,
    initials: c.name
      .split(' ')
      .map((word) => word[0])
      .join(''),
  }));
  protected readonly open = signal(false);

  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !this.host.nativeElement.contains(next)) this.open.set(false);
  }

  protected onEscape(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger().nativeElement.focus(); // the focused link is about to disappear
  }

  protected onOutside(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
}
