import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

export interface SelectOption<T extends string | number = string> {
  readonly value: T;
  readonly label: string;
  /** Optional muted text on the right of the option. */
  readonly hint?: string;
}

let nextId = 0;

/**
 * Custom select (combobox + listbox) matching the design system.
 * `<dropdown label="Speed" [options]="opts" [value]="v" (valueChange)="set($event)" />`
 *
 * Keyboard: ↓/↑ move, Home/End jump, Enter/Space choose, Esc/Tab close, typing jumps to
 * the first option starting with that letter. Opens upward when there is no room below.
 */
@Component({
  selector: 'dropdown',
  templateUrl: './select.html',
  styleUrl: './select.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.sm]': "size() === 'sm'",
    '[class.is-open]': 'open()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class Select<T extends string | number = string> {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly options = input.required<readonly SelectOption<T>[]>();
  readonly value = model<T | undefined>(undefined);
  /** Accessible name (visible labels should still be rendered by the parent). */
  readonly label = input('Select');
  readonly placeholder = input('Select…');
  readonly size = input<'md' | 'sm'>('md');
  readonly disabled = input(false);

  protected readonly open = signal(false);
  protected readonly active = signal(0);
  protected readonly dropUp = signal(false);
  /** Align the panel to the trigger's right edge when it would overflow the viewport. */
  protected readonly alignEnd = signal(false);
  protected readonly listId = `select-${nextId++}`;

  protected readonly selected = computed(() =>
    this.options().find((o) => o.value === this.value()),
  );

  protected toggle(): void {
    if (this.disabled()) return;
    if (this.open()) this.close();
    else this.openList();
  }

  protected openList(): void {
    const opts = this.options();
    if (!opts.length || this.disabled()) return;
    const rect = this.host.nativeElement.getBoundingClientRect();
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    const vw = this.host.nativeElement.ownerDocument.documentElement.clientWidth || 1024;
    const PANEL_MAX_WIDTH = 320; // matches .list max-width (20rem)
    this.alignEnd.set(rect.left + Math.max(rect.width, PANEL_MAX_WIDTH) > vw - 8);
    const listHeight = Math.min(288, opts.length * 34 + 12);
    this.dropUp.set(rect.bottom + listHeight + 8 > vh && rect.top > listHeight + 8);
    const idx = opts.findIndex((o) => o.value === this.value());
    this.active.set(idx >= 0 ? idx : 0);
    this.open.set(true);
    this.scrollActiveIntoView();
  }

  close(): void {
    this.open.set(false);
  }

  protected choose(option: SelectOption<T>): void {
    if (option.value !== this.value()) this.value.set(option.value);
    this.close();
    this.host.nativeElement.querySelector<HTMLButtonElement>('.trigger')?.focus();
  }

  protected optionId(index: number): string {
    return `${this.listId}-opt-${index}`;
  }

  protected onKey(event: KeyboardEvent): void {
    const opts = this.options();
    if (!opts.length) return;
    const last = opts.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.open()) this.openList();
        else this.move(Math.min(last, this.active() + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!this.open()) this.openList();
        else this.move(Math.max(0, this.active() - 1));
        break;
      case 'Home':
        if (this.open()) {
          event.preventDefault();
          this.move(0);
        }
        break;
      case 'End':
        if (this.open()) {
          event.preventDefault();
          this.move(last);
        }
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (this.open()) this.choose(opts[this.active()]);
        else this.openList();
        break;
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          event.stopPropagation();
          this.close();
        }
        break;
      case 'Tab':
        this.close();
        break;
      default:
        if (event.key.length === 1 && /\S/.test(event.key)) {
          const ch = event.key.toLowerCase();
          const from = this.open() ? this.active() + 1 : 0;
          const order = [...opts.slice(from), ...opts.slice(0, from)];
          const hit = order.find((o) => o.label.toLowerCase().startsWith(ch));
          if (hit) {
            const idx = opts.indexOf(hit);
            if (this.open()) this.move(idx);
            else if (hit.value !== this.value()) this.value.set(hit.value);
          }
        }
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  private move(index: number): void {
    this.active.set(index);
    this.scrollActiveIntoView();
  }

  private scrollActiveIntoView(): void {
    queueMicrotask(() => {
      const el = this.host.nativeElement.querySelector<HTMLElement>(
        `#${this.optionId(this.active())}`,
      );
      el?.scrollIntoView?.({ block: 'nearest' });
    });
  }
}
