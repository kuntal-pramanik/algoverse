import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

export interface SelectOption<T extends string | number = string> {
  readonly value: T;
  readonly label: string;
  /** Optional muted text on the right of the option. */
  readonly hint?: string;
}

/** Where the open panel sits, in px from the edges of the window. */
interface PanelPlace {
  readonly left: number | null;
  readonly right: number | null;
  readonly top: number | null;
  readonly bottom: number | null;
  readonly minWidth: number;
  readonly maxHeight: number;
}

const GAP = 6;
const EDGE = 8;
/** Match `.list` in the style sheet (20rem / 18rem). */
const PANEL_MAX_WIDTH = 320;
const PANEL_MAX_HEIGHT = 288;

let nextId = 0;

/**
 * Custom select (combobox + listbox) matching the design system.
 * `<dropdown label="Speed" [options]="opts" [value]="v" (valueChange)="set($event)" />`
 *
 * Keyboard: ↓/↑ move, Home/End jump, Enter/Space choose, Esc/Tab close, typing jumps to
 * the first option starting with that letter. Opens upward when there is no room below.
 *
 * The panel is a popover: it opens in the browser's top layer, so no scrolling or clipping parent
 * can cut it off (or grow a scrollbar because of it) and nothing is drawn over it.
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
  protected readonly place = signal<PanelPlace | null>(null);
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  protected readonly listId = `select-${nextId++}`;

  protected readonly selected = computed(() =>
    this.options().find((o) => o.value === this.value()),
  );

  constructor() {
    effect((onCleanup) => {
      const list = this.list()?.nativeElement;
      if (!list) return;
      list.showPopover?.();
      untracked(() => this.scrollActiveIntoView());
      // stay with the trigger while the page or a box around it scrolls
      const follow = (event: Event) => {
        if (event.target !== list) this.position();
      };
      window.addEventListener('scroll', follow, { capture: true, passive: true });
      window.addEventListener('resize', follow);
      onCleanup(() => {
        window.removeEventListener('scroll', follow, { capture: true });
        window.removeEventListener('resize', follow);
      });
    });
  }

  protected toggle(): void {
    if (this.disabled()) return;
    if (this.open()) this.close();
    else this.openList();
  }

  protected openList(): void {
    const opts = this.options();
    if (!opts.length || this.disabled()) return;
    this.position();
    const idx = opts.findIndex((o) => o.value === this.value());
    this.active.set(idx >= 0 ? idx : 0);
    this.open.set(true);
  }

  /** Places the panel next to the trigger, on the side with room for it. */
  private position(): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    const root = this.host.nativeElement.ownerDocument.documentElement;
    const vw = root.clientWidth || 1024;
    const vh = root.clientHeight || window.innerHeight;
    const end = rect.left + Math.max(rect.width, PANEL_MAX_WIDTH) > vw - EDGE;
    const wanted = Math.min(PANEL_MAX_HEIGHT, this.options().length * 34 + 12);
    const below = vh - rect.bottom - GAP - EDGE;
    const above = rect.top - GAP - EDGE;
    const up = below < wanted && above > below;
    this.alignEnd.set(end);
    this.dropUp.set(up);
    this.place.set({
      left: end ? null : rect.left,
      right: end ? vw - rect.right : null,
      top: up ? null : rect.bottom + GAP,
      bottom: up ? vh - rect.top + GAP : null,
      minWidth: rect.width,
      maxHeight: Math.min(PANEL_MAX_HEIGHT, Math.max(96, up ? above : below)),
    });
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
