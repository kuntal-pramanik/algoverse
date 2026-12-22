import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  effect,
  inject,
  model,
  viewChild,
} from '@angular/core';
import { MARKER_LABELS, MarkerKind } from '../../shared/player/markers';

interface Shortcut {
  readonly keys: readonly string[];
  readonly text: string;
}

/** Overlay with every keyboard shortcut and the meaning of the timeline marks (opened with `?`). */
@Component({
  selector: 'shortcuts-dialog',
  templateUrl: './shortcuts-dialog.html',
  styleUrl: './shortcuts-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShortcutsDialog {
  readonly open = model(false);
  private readonly doc = inject(DOCUMENT);
  private readonly closeButton = viewChild<ElementRef<HTMLElement>>('close');
  private before: Element | null = null;

  protected readonly groups: readonly { title: string; items: readonly Shortcut[] }[] = [
    {
      title: 'Playback',
      items: [
        { keys: ['Space'], text: 'Play / pause' },
        { keys: ['←', '→'], text: 'Previous / next step' },
        { keys: ['Shift', '← →'], text: 'Previous / next mark on the timeline' },
        { keys: ['Home', 'End'], text: 'First / last step' },
        { keys: ['F'], text: 'Presentation mode on / off' },
        { keys: ['N'], text: 'Read every step aloud on / off' },
        { keys: ['B'], text: 'Bookmark this step' },
        { keys: ['1', '2', '3'], text: 'Answer a prediction' },
        { keys: ['Enter'], text: 'Continue after a prediction' },
      ],
    },
    {
      title: 'Vim-style (presenting)',
      items: [
        { keys: ['h', 'l'], text: 'Previous / next step (also k / j)' },
        { keys: ['5', 'l'], text: 'A count first moves that many steps' },
        { keys: ['g', 'g'], text: 'First step (also ^)' },
        { keys: ['G'], text: 'Last step (also $); 12G goes to step 12' },
        { keys: ['[', ']'], text: 'Previous / next mark on the timeline' },
        { keys: ['{', '}'], text: 'Previous / next bookmark' },
        { keys: ["'", '3'], text: 'Go to the third bookmark' },
      ],
    },
    {
      title: 'Everywhere',
      items: [
        { keys: ['Ctrl', 'K'], text: 'Search topics and actions' },
        { keys: ['Ctrl', 'B'], text: 'Sidebar wide / narrow' },
        { keys: ['?'], text: 'This list' },
        { keys: ['Esc'], text: 'Close' },
      ],
    },
    {
      title: 'Zoom (every drawing)',
      items: [
        { keys: ['+', '−'], text: 'Zoom in / out, 50 % to 600 % (or the buttons on the canvas)' },
        { keys: ['0'], text: 'Back to 100 %' },
        { keys: ['Ctrl', 'wheel'], text: 'Zoom at the pointer (or pinch on a trackpad)' },
        { keys: ['drag'], text: 'Move around while zoomed in' },
        { keys: ['minimap'], text: 'Click or drag to jump to another part' },
      ],
    },
  ];
  protected readonly marks = Object.entries(MARKER_LABELS) as [MarkerKind, string][];

  constructor() {
    effect(() => {
      if (this.open()) {
        this.before = this.doc.activeElement;
        queueMicrotask(() => this.closeButton()?.nativeElement.focus());
      } else {
        (this.before as HTMLElement | null)?.focus?.();
        this.before = null;
      }
    });
  }

  /** Keys stay inside the dialog, so they do not also step the animation behind it. */
  protected onKey(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key === 'Escape' || event.key === '?') this.open.set(false);
    // the close button is the only control, so Tab has nowhere else to go
    if (event.key === 'Tab') event.preventDefault();
  }
}
