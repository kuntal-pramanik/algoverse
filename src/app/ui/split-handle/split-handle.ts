import { ChangeDetectionStrategy, Component, input, model, output, signal } from '@angular/core';
import { Tooltip } from '../tooltip/tooltip';

const STEP = 24;

/**
 * Vertical divider that changes the width of the column on its right: drag it, use ←/→ while it
 * has the focus, double-click to reset, or press the button to hide the column.
 */
@Component({
  selector: 'split-handle',
  imports: [Tooltip],
  templateUrl: './split-handle.html',
  styleUrl: './split-handle.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.dragging]': 'dragging()' },
})
export class SplitHandle {
  /** Width of the right column in px. */
  readonly width = model.required<number>();
  readonly min = input(260);
  readonly max = input(720);
  readonly initial = input(360);
  readonly collapsed = model(false);
  readonly label = input('side panel');
  /** Emitted when a change is complete (pointer released, key pressed) – the time to store it. */
  readonly settled = output<void>();

  protected readonly dragging = signal(false);
  private from = { x: 0, width: 0 };

  protected start(event: PointerEvent): void {
    if (event.button) return;
    event.preventDefault();
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    this.from = { x: event.clientX, width: this.width() };
    this.dragging.set(true);
  }

  protected move(event: PointerEvent): void {
    if (this.dragging()) this.resize(this.from.width + this.from.x - event.clientX);
  }

  protected end(): void {
    if (!this.dragging()) return;
    this.dragging.set(false);
    this.settled.emit();
  }

  protected reset(): void {
    this.resize(this.initial());
    this.settled.emit();
  }

  protected onKey(event: KeyboardEvent): void {
    const to =
      event.key === 'ArrowLeft'
        ? this.width() + STEP
        : event.key === 'ArrowRight'
          ? this.width() - STEP
          : event.key === 'Home'
            ? this.min()
            : event.key === 'End'
              ? this.max()
              : null;
    if (to === null) return;
    // the page uses the arrow keys for stepping
    event.preventDefault();
    event.stopPropagation();
    this.resize(to);
    this.settled.emit();
  }

  protected toggle(): void {
    this.collapsed.set(!this.collapsed());
    this.settled.emit();
  }

  private resize(width: number): void {
    this.width.set(Math.round(Math.min(this.max(), Math.max(this.min(), width))));
  }
}
