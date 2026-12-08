import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CellDatum } from '../../../../ui/array-cells/array-cells';

const SIZE = 340;
const C = SIZE / 2;
const R = 105;

/** Circular-queue drawing: slots on a ring with sliding front / rear markers. */
@Component({
  selector: 'ring-buffer',
  templateUrl: './ring-buffer.html',
  styleUrl: './ring-buffer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RingBuffer {
  readonly slots = input.required<readonly CellDatum[]>();
  readonly front = input.required<number>();
  readonly rear = input.required<number>();
  readonly count = input(0);

  protected readonly size = SIZE;
  protected readonly c = C;
  protected readonly r = R;

  private point(i: number, radius: number): { x: number; y: number } {
    const n = Math.max(1, this.slots().length);
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: C + radius * Math.cos(a), y: C + radius * Math.sin(a) };
  }

  protected readonly placed = computed(() =>
    this.slots().map((cell, i) => {
      const p = this.point(i, R);
      const l = this.point(i, R - 46);
      return {
        cell,
        i,
        t: `translate(${p.x}px, ${p.y}px)`,
        lx: l.x,
        ly: l.y,
        cls: `vs-${cell.state ?? 'default'}`,
      };
    }),
  );

  protected readonly frontT = computed(() => this.marker(this.front(), 0));
  protected readonly rearT = computed(() =>
    this.marker(this.rear(), this.rear() === this.front() ? 18 : 0),
  );

  private marker(i: number, offset: number): string {
    const p = this.point(i, R + 50 + offset);
    return `translate(${p.x}px, ${p.y}px)`;
  }
}
