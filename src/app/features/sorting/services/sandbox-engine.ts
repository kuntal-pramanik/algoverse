import { Injectable } from '@angular/core';
import { Frame } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { BarDatum } from '../../../ui/bar-chart/bar-chart';
import { SortState } from '../models/sorting';
import { SANDBOX_OP_LIMIT, SandboxResult } from './sandbox-exec';

/** Turns the operations recorded from the learner's code into animation frames. */
@Injectable({ providedIn: 'root' })
export class SandboxEngine {
  /** Single frame showing the input before the code has run. */
  idle(values: readonly number[]): Frame<SortState> {
    return {
      state: { bars: values.map((value, id) => ({ id, value })), comparisons: 0, writes: 0 },
      note: 'Write the body of sort(n, compare, swap) and press Run – every compare and swap your code makes is animated here.',
      line: -1,
    };
  }

  frames(values: readonly number[], result: SandboxResult): Frame<SortState>[] {
    const items = values.map((value, id) => ({ id, value }));
    let comparisons = 0;
    let swaps = 0;
    const snap = (
      note: string,
      marks: ReadonlyMap<number, VisualState>,
      vars: Record<string, string | number> = {},
    ): Frame<SortState> => ({
      state: {
        bars: items.map<BarDatum>((it, k) => ({ id: it.id, value: it.value, state: marks.get(k) })),
        comparisons,
        writes: swaps * 2,
      },
      note,
      line: -1,
      vars: { ...vars, comparisons, swaps },
    });

    const frames: Frame<SortState>[] = [
      snap(
        `Your code gets n = ${values.length} and two tools: compare(i, j) returns a negative number, 0 or a positive number (like a[i] − a[j]); swap(i, j) exchanges two values. Let's watch what it does.`,
        new Map(),
      ),
    ];
    for (const op of result.ops) {
      const { i, j } = op;
      if (op.op === 'compare') {
        comparisons++;
        const x = items[i].value;
        const y = items[j].value;
        const verdict =
          op.r > 0
            ? `${x} > ${y} → positive`
            : op.r < 0
              ? `${x} < ${y} → negative`
              : `${x} = ${y} → 0`;
        frames.push(
          snap(
            `compare(${i}, ${j}): a[${i}] = ${x} vs a[${j}] = ${y}, ${verdict}.`,
            new Map([
              [i, 'compare'],
              [j, 'compare'],
            ]),
            { i, j, result: op.r },
          ),
        );
      } else {
        swaps++;
        [items[i], items[j]] = [items[j], items[i]];
        frames.push(
          snap(
            `swap(${i}, ${j}): ${items[i].value} and ${items[j].value} change places.`,
            new Map([
              [i, 'swap'],
              [j, 'swap'],
            ]),
            { i, j },
          ),
        );
      }
    }
    frames.push(
      this.summary(
        items.map((it) => it.value),
        result,
        comparisons,
        swaps,
        snap,
      ),
    );
    return frames;
  }

  private summary(
    a: readonly number[],
    result: SandboxResult,
    comparisons: number,
    swaps: number,
    snap: (note: string, marks: ReadonlyMap<number, VisualState>) => Frame<SortState>,
  ): Frame<SortState> {
    const counts = `${comparisons} comparison${comparisons === 1 ? '' : 's'} and ${swaps} swap${swaps === 1 ? '' : 's'}`;
    if (result.error) {
      const error = /[.!?]$/.test(result.error) ? result.error : `${result.error}.`;
      return snap(
        `${result.timedOut ? '' : 'Your code stopped with an error – '}${error} The animation shows the ${counts} it made before that.`,
        new Map(),
      );
    }
    if (result.truncated) {
      return snap(
        `Stopped after ${SANDBOX_OP_LIMIT} operations so the animation stays watchable – try fewer values, or check for a loop that never ends.`,
        new Map(),
      );
    }
    const bad = a.findIndex((v, k) => k < a.length - 1 && v > a[k + 1]);
    if (bad === -1) {
      return snap(
        `Sorted! Your function sorted ${a.length} values with ${counts}.`,
        new Map(a.map((_, k) => [k, 'sorted'])),
      );
    }
    return snap(
      `Not sorted yet: a[${bad}] = ${a[bad]} is bigger than a[${bad + 1}] = ${a[bad + 1]}. Your code finished after ${counts} – look for a loop that stops too early.`,
      new Map([
        [bad, 'removed'],
        [bad + 1, 'removed'],
      ]),
    );
  }
}
