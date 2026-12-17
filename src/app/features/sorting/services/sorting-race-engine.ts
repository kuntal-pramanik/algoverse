import { Injectable, inject } from '@angular/core';
import { Frame, VarValue } from '../../../shared/player/frame';
import { RaceLane, RaceState, SortAlgorithmId, SortState } from '../models/sorting';
import { SortingEngine } from './sorting-engine';

const fmt = (n: number): string => n.toLocaleString('en-US');

/**
 * Builds a two-lane race: both algorithms get the same input, their own frames are generated
 * by `SortingEngine`, and race step `t` shows each lane at its own step `t` (a lane that has
 * finished stays on its final, sorted frame).
 */
@Injectable({ providedIn: 'root' })
export class SortingRaceEngine {
  private readonly sorting = inject(SortingEngine);

  /** Short display name, e.g. "Bubble" for "Bubble Sort". */
  name(id: SortAlgorithmId): string {
    return this.sorting.info(id).name.replace(/ Sort.*$/, '');
  }

  race(
    leftId: SortAlgorithmId,
    rightId: SortAlgorithmId,
    values: readonly number[],
  ): Frame<RaceState>[] {
    const runs = [leftId, rightId].map((id) => ({
      id,
      name: this.name(id),
      frames: this.sorting.generate(id, values),
    }));
    // a lane's steps are its frames after the intro
    const steps = runs.map((r) => r.frames.length - 1);
    const total = Math.max(...steps);
    const [a, b] = runs;
    const [sa, sb] = steps;
    const winner: SortAlgorithmId | 'tie' = sa === sb ? 'tie' : sa < sb ? a.id : b.id;

    const lane = (k: 0 | 1, t: number): RaceLane => {
      const run = runs[k];
      const i = Math.min(t, steps[k]);
      const frame = run.frames[i];
      return {
        id: run.id,
        name: run.name,
        sort: frame.state,
        note: frame.note,
        step: i,
        steps: steps[k],
        done: t >= steps[k],
      };
    };
    const vars = (l: readonly [RaceLane, RaceLane]): Record<string, VarValue> => {
      const out: Record<string, VarValue> = {};
      for (const x of l) {
        out[`${x.name} steps`] = x.step;
        out[`${x.name} comparisons`] = x.sort.comparisons;
        out[`${x.name} writes`] = x.sort.writes;
      }
      return out;
    };

    const frames: Frame<RaceState>[] = [];
    for (let t = 0; t <= total; t++) {
      const lanes = [lane(0, t), lane(1, t)] as const;
      const [la, lb] = lanes;
      const finishedNow = lanes.filter((l) => l.steps === t);
      let note: string;
      if (t === 0) {
        note = `Race: ${a.name} vs ${b.name} on the same ${values.length} numbers. Both lanes take one step at a time (usually one comparison or one move), so the lane that needs fewer steps finishes first.`;
      } else if (t === total) {
        note = this.summary(la.sort, lb.sort, a.name, b.name, sa, sb);
      } else if (finishedNow.length) {
        const other = lanes.find((l) => !l.done);
        note = `${finishedNow.map((l) => l.name).join(' and ')} finished after ${fmt(t)} steps!${other ? ` ${other.name} is still sorting (${fmt(other.sort.comparisons)} comparisons so far).` : ''}`;
      } else if (la.done || lb.done) {
        const done = la.done ? la : lb;
        const run = la.done ? lb : la;
        note = `Step ${fmt(t)}: ${done.name} is already done; ${run.name} keeps going – ${fmt(run.sort.comparisons)} comparisons and ${fmt(run.sort.writes)} writes so far.`;
      } else {
        note =
          la.sort.comparisons === lb.sort.comparisons
            ? `Step ${fmt(t)}: both still sorting, level at ${fmt(la.sort.comparisons)} comparisons each.`
            : `Step ${fmt(t)}: both still sorting. ${(la.sort.comparisons < lb.sort.comparisons ? la : lb).name} has made fewer comparisons: ${a.name} ${fmt(la.sort.comparisons)} vs ${b.name} ${fmt(lb.sort.comparisons)}.`;
      }
      frames.push({
        state: { lanes, step: t, winner: t >= Math.min(sa, sb) ? winner : undefined },
        note,
        vars: vars(lanes),
      });
    }
    return frames;
  }

  private summary(
    ea: SortState,
    eb: SortState,
    na: string,
    nb: string,
    sa: number,
    sb: number,
  ): string {
    const counts = `Comparisons ${fmt(ea.comparisons)} vs ${fmt(eb.comparisons)}, writes ${fmt(ea.writes)} vs ${fmt(eb.writes)}.`;
    if (sa === sb) return `It's a tie: both needed ${fmt(sa)} steps. ${counts}`;
    const [win, lose, ws, ls] = sa < sb ? [na, nb, sa, sb] : [nb, na, sb, sa];
    const ratio = ls / Math.max(1, ws);
    const by = ratio >= 1.5 ? `${ratio.toFixed(1)}× fewer steps` : `${fmt(ls - ws)} fewer steps`;
    return `${win} wins with ${fmt(ws)} steps against ${lose}'s ${fmt(ls)} – ${by}. ${counts}`;
  }
}
