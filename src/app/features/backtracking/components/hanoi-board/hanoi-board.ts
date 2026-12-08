import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HanoiState, PEG_NAMES } from '../../models/backtracking';

const W = 600;
const DISK_H = 22;
const BASE_Y_PAD = 30;

/** SVG Tower of Hanoi: disks slide between pegs via CSS transform transitions. */
@Component({
  selector: 'hanoi-board',
  templateUrl: './hanoi-board.html',
  styleUrl: './hanoi-board.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HanoiBoard {
  readonly state = input.required<HanoiState>();
  readonly disks = input.required<number>();

  protected readonly names = PEG_NAMES;
  protected readonly width = W;
  protected readonly height = computed(() => (this.disks() + 2) * DISK_H + BASE_Y_PAD + 30);
  protected readonly baseY = computed(() => this.height() - BASE_Y_PAD);
  protected readonly pegX = [W / 6, W / 2, (5 * W) / 6];
  protected readonly diskH = DISK_H;

  /** Disks in stable order (by size) with their target position. */
  protected readonly placed = computed(() => {
    const { pegs, moving } = this.state();
    const max = Math.max(1, this.disks());
    const out: { size: number; x: number; y: number; w: number; fill: string; moving: boolean }[] =
      [];
    pegs.forEach((peg, p) =>
      peg.forEach((size, level) => {
        const w = 40 + (150 * size) / max;
        out.push({
          size,
          w,
          x: this.pegX[p] - w / 2,
          y: this.baseY() - (level + 1) * DISK_H,
          fill: `hsl(${250 - (size - 1) * (200 / max)} 85% 62%)`,
          moving: moving?.disk === size,
        });
      }),
    );
    return out.sort((a, b) => a.size - b.size);
  });
}
