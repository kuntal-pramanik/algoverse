import { Injectable } from '@angular/core';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum, CellPointer } from '../../../ui/array-cells/array-cells';
import { Job, JobState } from '../models/greedy';

export const JOBS_CODE: readonly string[] = [
  'sort jobs by profit (highest first)',
  'slot[1..maxDeadline] ← free',
  'for each job j in that order',
  '  for t ← min(j.deadline, maxDeadline) down to 1',
  '    if slot[t] is free',
  '      slot[t] ← j; profit += j.profit; break',
  '  if no free slot: reject j',
  'return scheduled jobs, profit',
];

/** Job sequencing with deadlines (unit-time jobs). */
@Injectable({ providedIn: 'root' })
export class JobsEngine {
  initial(jobs: readonly Job[]): JobState {
    const max = maxDeadline(jobs);
    return {
      jobs: jobs.map((j) => ({ ...j, state: 'default', slot: null })),
      slots: Array.from({ length: max }, (_, t) => ({
        id: `s${t}`,
        value: '—',
        caption: `t${t + 1}`,
        empty: true,
      })),
      pointers: [],
      profit: 0,
    };
  }

  solve(jobs: readonly Job[]): number {
    return this.generate(jobs).at(-1)!.state.profit;
  }

  generate(jobs: readonly Job[]): Frame<JobState>[] {
    const rec = new FrameRecorder<JobState>();
    const max = maxDeadline(jobs);
    let order: Job[] = [...jobs];
    const slots: (Job | null)[] = new Array(max).fill(null);
    const states = new Map<string, VisualState>();
    const slotOf = new Map<string, number>();
    let profit = 0;

    const snap = (
      note: string,
      line: number,
      vars: Record<string, VarValue> = {},
      pointer?: { t: number; tone: VisualState },
      hotSlot?: { t: number; state: VisualState },
    ) => {
      const cells: CellDatum[] = slots.map((j, t) => ({
        id: `s${t}`,
        value: j ? j.id : '—',
        caption: `t${t + 1}`,
        empty: !j,
        state: hotSlot?.t === t ? hotSlot.state : j ? 'sorted' : undefined,
      }));
      const pointers: CellPointer[] = pointer
        ? [{ index: pointer.t, label: `t=${pointer.t + 1}`, tone: pointer.tone }]
        : [];
      rec.add({
        state: {
          jobs: order.map((j) => ({
            ...j,
            state: states.get(j.id) ?? 'default',
            slot: slotOf.get(j.id) ?? null,
          })),
          slots: cells,
          pointers,
          profit,
        },
        note,
        line,
        vars: { ...vars, profit },
      });
    };

    snap(
      `Goal: each job takes one time slot and pays its profit only if finished by its deadline. Greedy idea: handle the most profitable jobs first, and put each one in the LATEST free slot before its deadline – that keeps earlier slots open for jobs with tighter deadlines.`,
      0,
      { jobs: jobs.length, maxDeadline: max },
    );
    order = [...jobs].sort((a, b) => b.profit - a.profit || a.deadline - b.deadline);
    snap(`Sort by profit: ${order.map((j) => `${j.id}(${j.profit})`).join(' → ')}.`, 0);
    snap(
      `There are ${max} slots (t1…t${max}) because the latest deadline is ${max}. All are free.`,
      1,
    );

    for (const j of order) {
      states.set(j.id, 'active');
      const startT = Math.min(j.deadline, max) - 1;
      snap(
        `Job ${j.id} (profit ${j.profit}, deadline ${j.deadline}): try slots from t${startT + 1} down to t1.`,
        3,
        { job: j.id, deadline: j.deadline },
      );
      let placed = false;
      for (let t = startT; t >= 0; t--) {
        const free = slots[t] === null;
        snap(
          `Slot t${t + 1} is ${free ? 'free' : `taken by ${slots[t]!.id}`}.`,
          4,
          { job: j.id, t: t + 1 },
          { t, tone: free ? 'found' : 'removed' },
          { t, state: free ? 'compare' : 'removed' },
        );
        if (free) {
          slots[t] = j;
          slotOf.set(j.id, t + 1);
          const before = profit;
          profit += j.profit;
          states.set(j.id, 'found');
          snap(
            `Schedule ${j.id} in t${t + 1}. Profit = ${before} + ${j.profit} = ${profit}.`,
            5,
            { job: j.id, t: t + 1 },
            { t, tone: 'found' },
            { t, state: 'new' },
          );
          placed = true;
          break;
        }
      }
      if (!placed) {
        states.set(j.id, 'removed');
        snap(
          `Every slot up to ${j.id}'s deadline (${j.deadline}) is already used by more profitable jobs – reject ${j.id}.`,
          6,
          { job: j.id },
        );
      }
    }

    const scheduled = slots.filter((s): s is Job => !!s).map((s) => s.id);
    snap(
      `Done! Schedule: ${slots.map((s, t) => `t${t + 1}=${s?.id ?? 'idle'}`).join(', ')}. Total profit ${profit} from ${scheduled.length} job${scheduled.length === 1 ? '' : 's'}.`,
      7,
    );
    return rec.frames();
  }
}

const maxDeadline = (jobs: readonly Job[]): number => Math.max(1, ...jobs.map((j) => j.deadline));
