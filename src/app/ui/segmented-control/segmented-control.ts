import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  input,
  model,
  viewChild,
} from '@angular/core';

export interface SegmentOption<T extends string = string> {
  readonly id: T;
  readonly label: string;
}

/** Pill-style single choice selector (algorithm / variant / mode). */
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

  constructor() {
    // On phones the options are one scrolling row: keep the selected one in view. Only the row
    // scrolls (scrollIntoView would move the page too).
    afterRenderEffect(() => {
      this.value();
      this.options();
      const row = this.row().nativeElement;
      const on = row.querySelector<HTMLElement>('.on');
      if (!on || row.scrollWidth <= row.clientWidth) return;
      const a = row.getBoundingClientRect();
      const b = on.getBoundingClientRect();
      row.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
    });
  }
}
