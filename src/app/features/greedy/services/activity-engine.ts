import { Injectable } from '@angular/core';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { Activity, ActivityState } from '../models/greedy';

export const ACTIVITY_CODE: readonly string[] = [
  'sort activities by finish time (earliest first)',
  'select a[0]; lastFinish ← a[0].end',
  'for i ← 1 to n − 1',
  '  if a[i].start ≥ lastFinish',
  '    select a[i]; lastFinish ← a[i].end',
  '  else skip a[i]  ▸ it overlaps',
  'return selected',
];

/** Activity selection by earliest finish time. */
@Injectable({ providedIn: 'root' })
export class ActivityEngine {
  /** Unsorted view before the first run. */
  initial(acts: readonly Activity[]): ActivityState {
    return {
      activities: acts.map((a, row) => ({ ...a, row, state: 'default' })),
      lastFinish: null,
      selected: [],
      horizon: horizon(acts),
    };
  }

  /** Greedy answer (ids in selection order). */
  solve(acts: readonly Activity[]): string[] {
    const sorted = sortByFinish(acts);
    const out: string[] = [];
    let last = -Infinity;
    for (const a of sorted) {
      if (a.start >= last) {
        out.push(a.id);
        last = a.end;
      }
    }
    return out;
  }

  generate(acts: readonly Activity[]): Frame<ActivityState>[] {
    const rec = new FrameRecorder<ActivityState>();
    const h = horizon(acts);
    let order: Activity[] = [...acts];
    const states = new Map<string, VisualState>();
    const selected: string[] = [];
    let lastFinish: number | null = null;

    const snap = (note: string, line: number, vars: Record<string, VarValue> = {}) =>
      rec.add({
        state: {
          activities: order.map((a, row) => ({ ...a, row, state: states.get(a.id) ?? 'default' })),
          lastFinish,
          selected: [...selected],
          horizon: h,
        },
        note,
        line,
        vars: { ...vars, lastFinish: lastFinish ?? '–', selected: selected.length },
      });

    snap(
      `Goal: attend as many activities as possible, but you can only be in one at a time. Greedy idea: always pick the activity that ends earliest – it leaves the most free time for everything after it.`,
      0,
      { n: acts.length },
    );

    order = sortByFinish(acts);
    snap(
      `Sort by finish time: ${order.map((a) => `${a.id}(${a.end})`).join(' → ')}. Now we can sweep left to right and never need to look back.`,
      0,
    );

    const first = order[0];
    selected.push(first.id);
    lastFinish = first.end;
    states.set(first.id, 'found');
    snap(
      `${first.id} finishes first (at ${first.end}), so choosing it can never hurt – take it. The room is busy until ${first.end}.`,
      1,
      { i: 0, activity: `${first.id} [${first.start}, ${first.end})` },
    );

    for (let i = 1; i < order.length; i++) {
      const a = order[i];
      const finish = lastFinish ?? 0;
      states.set(a.id, 'compare');
      const fits = a.start >= finish;
      snap(
        `Check ${a.id} [${a.start}, ${a.end}): does it start (${a.start}) at or after the last chosen finish (${finish})? ${fits ? 'Yes' : 'No'}.`,
        3,
        { i, activity: `${a.id} [${a.start}, ${a.end})`, test: `${a.start} ≥ ${finish} → ${fits}` },
      );
      if (fits) {
        selected.push(a.id);
        lastFinish = a.end;
        states.set(a.id, 'found');
        snap(`${a.id} does not overlap anything chosen – select it. Busy until ${a.end} now.`, 4, {
          i,
        });
      } else {
        states.set(a.id, 'removed');
        snap(
          `${a.id} starts at ${a.start}, before ${finish} – it would clash with what we already chose. Skip it.`,
          5,
          { i },
        );
      }
    }

    snap(
      `Done! Selected ${selected.length} of ${acts.length} activities: ${selected.join(', ')}. Earliest-finish-first is provably optimal – no other choice fits more activities.`,
      6,
    );
    return rec.frames();
  }
}

const sortByFinish = (acts: readonly Activity[]): Activity[] =>
  [...acts].sort((a, b) => a.end - b.end || a.start - b.start);

const horizon = (acts: readonly Activity[]): number => Math.max(1, ...acts.map((a) => a.end));
