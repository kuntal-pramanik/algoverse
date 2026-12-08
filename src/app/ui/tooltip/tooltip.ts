import { DOCUMENT, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

const SHOW_DELAY_MS = 280;
const GAP = 8;

/**
 * Lightweight tooltip: `<button tooltip="Play (Space)" tooltipPlacement="bottom">`.
 * Renders one glassy bubble appended to <body> (styled globally as `.tooltip`),
 * shown on hover/focus after a short delay, hidden on leave, click, Escape or scroll.
 * Browser-only by construction: everything is driven by DOM events.
 */
@Directive({
  selector: '[tooltip]',
  host: {
    '(mouseenter)': 'schedule()',
    '(focusin)': 'schedule()',
    '(mouseleave)': 'hide()',
    '(focusout)': 'hide()',
    '(pointerdown)': 'hide()',
    '(document:keydown.escape)': 'hide()',
    '(window:scroll)': 'hide()',
  },
})
export class Tooltip {
  readonly text = input<string | null | undefined>(undefined, { alias: 'tooltip' });
  readonly placement = input<TooltipPlacement>('top', { alias: 'tooltipPlacement' });
  /** Optional muted hint after the text, e.g. a keyboard shortcut. */
  readonly hint = input<string | undefined>(undefined, { alias: 'tooltipHint' });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly doc = inject(DOCUMENT);
  private bubble: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.hide());
  }

  protected schedule(): void {
    if (!this.text()) return;
    this.clearTimer();
    this.timer = setTimeout(() => this.show(), SHOW_DELAY_MS);
  }

  /** Shows immediately (used by tests and keyboard focus). */
  show(): void {
    const text = this.text();
    if (!text || this.bubble) return;
    const el = this.doc.createElement('div');
    el.className = 'tooltip';
    el.setAttribute('role', 'tooltip');
    el.textContent = text;
    const hint = this.hint();
    if (hint) {
      const kbd = this.doc.createElement('kbd');
      kbd.textContent = hint;
      el.appendChild(kbd);
    }
    this.doc.body.appendChild(el);
    this.bubble = el;
    this.position(el);
    requestAnimationFrame(() => el.classList.add('in'));
  }

  hide(): void {
    this.clearTimer();
    this.bubble?.remove();
    this.bubble = null;
  }

  private position(el: HTMLElement): void {
    const r = this.host.nativeElement.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const vw = this.doc.documentElement.clientWidth || 1024;
    const vh = this.doc.documentElement.clientHeight || 768;
    let placement = this.placement();
    // flip when there is no room
    if (placement === 'top' && r.top - b.height - GAP < 0) placement = 'bottom';
    if (placement === 'bottom' && r.bottom + b.height + GAP > vh) placement = 'top';
    if (placement === 'right' && r.right + b.width + GAP > vw) placement = 'left';
    if (placement === 'left' && r.left - b.width - GAP < 0) placement = 'right';

    let top: number;
    let left: number;
    switch (placement) {
      case 'bottom':
        top = r.bottom + GAP;
        left = r.left + r.width / 2 - b.width / 2;
        break;
      case 'left':
        top = r.top + r.height / 2 - b.height / 2;
        left = r.left - b.width - GAP;
        break;
      case 'right':
        top = r.top + r.height / 2 - b.height / 2;
        left = r.right + GAP;
        break;
      default:
        top = r.top - b.height - GAP;
        left = r.left + r.width / 2 - b.width / 2;
    }
    left = Math.max(6, Math.min(left, vw - b.width - 6));
    top = Math.max(6, Math.min(top, vh - b.height - 6));
    el.dataset['placement'] = placement;
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
