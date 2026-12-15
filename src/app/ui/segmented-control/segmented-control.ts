import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';

export interface SegmentOption<T extends string = string> {
  readonly id: T;
  readonly label: string;
}

/**
 * Pill-style single choice selector (algorithm / variant / mode). Always one row: when the options
 * do not fit, the row scrolls (swipe, wheel or the arrow buttons) and keeps the selected one in view.
 */
@Component({
  selector: 'segmented-control',
  templateUrl: './segmented-control.html',
  styleUrl: './segmented-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SegmentedControl<T extends string = string> {
  readonly options = input.required<readonly SegmentOption<T>[]>();
  readonly value = model.required<T>();
  readonly label = input('Options');
  readonly disabled = input(false);
  private readonly row = viewChild.required<ElementRef<HTMLElement>>('row');

  /** More options are hidden on this side. */
  protected readonly before = signal(false);
  protected readonly after = signal(false);

  constructor() {
    const destroyed = inject(DestroyRef);
    afterRenderEffect(() => {
      this.value();
      this.options();
      this.centre();
    });
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const watch = new ResizeObserver(() => this.centre());
      watch.observe(this.row().nativeElement);
      destroyed.onDestroy(() => watch.disconnect());
    });
  }

  /** Updates which sides can scroll further. */
  protected measure(): void {
    const row = this.row().nativeElement;
    this.before.set(row.scrollLeft > 2);
    this.after.set(row.scrollLeft + row.clientWidth < row.scrollWidth - 2);
  }

  protected page(direction: 1 | -1): void {
    const row = this.row().nativeElement;
    row.scrollBy?.({ left: direction * row.clientWidth * 0.7, behavior: 'smooth' });
  }

  /** Only the row scrolls (scrollIntoView would move the page too). */
  private centre(): void {
    const row = this.row().nativeElement;
    const on = row.querySelector<HTMLElement>('.on');
    if (on && row.scrollWidth > row.clientWidth) {
      const a = row.getBoundingClientRect();
      const b = on.getBoundingClientRect();
      row.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
    }
    this.measure();
  }
}
