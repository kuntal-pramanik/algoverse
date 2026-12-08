import { Injectable } from '@angular/core';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { ListState, OpResult } from '../models/linear';
import { nodeAddress } from './linked-list-engine';

type Vars = Record<string, VarValue>;

export const CYCLE_MAX = 10;
export const MERGE_MAX = 7;
const GAP = 110;

// ── Floyd cycle detection ─────────────────────────────────────────
export interface CycleModel {
  readonly values: readonly number[];
  /** Index the tail points back to, or −1 for no cycle. */
  readonly loopAt: number;
}

export const CYCLE_CODE = [
  'slow ← head; fast ← head',
  'while fast ≠ null and fast.next ≠ null',
  '  slow ← slow.next; fast ← fast.next.next',
  '  if slow = fast: cycle found → phase 2',
  'return "no cycle"',
  'phase 2: p ← head; q ← meeting point',
  'while p ≠ q: p ← p.next; q ← q.next',
  'return p   ▸ the node where the loop starts',
];

// ── Merge two sorted lists ───────────────────────────────────────
export interface MergeModel {
  readonly a: readonly number[];
  readonly b: readonly number[];
}

export const MERGE_CODE = [
  'dummy ← new Node(); tail ← dummy',
  'while a ≠ null and b ≠ null',
  '  if a.value ≤ b.value: tail.next ← a; a ← a.next',
  '  else: tail.next ← b; b ← b.next',
  '  tail ← tail.next',
  'tail.next ← (a ≠ null ? a : b)   ▸ attach the rest',
  'return dummy.next',
];

const DUMMY = 999;
const bId = (j: number) => 100 + j;

/** Floyd tortoise-and-hare and merging two sorted linked lists. */
@Injectable({ providedIn: 'root' })
export class ListAlgorithmsEngine {
  // ── cycle detection ───────────────────────────────────────────

  /** Next index after i, or null at the end of an acyclic list. */
  next(m: CycleModel, i: number): number | null {
    if (i + 1 < m.values.length) return i + 1;
    return m.loopAt >= 0 ? m.loopAt : null;
  }

  drawCycle(
    m: CycleModel,
    ptrs: Record<string, number | null> = {},
    states: ReadonlyMap<number, VisualState> = new Map(),
  ): ListState {
    const n = m.values.length;
    const labels = new Map<number, string[]>();
    for (const [label, idx] of Object.entries(ptrs)) {
      if (idx === null) continue;
      labels.set(idx, [...(labels.get(idx) ?? []), label]);
    }
    const nodes: GraphNodeDatum[] = m.values.map((v, i) => ({
      id: i,
      x: 40 + i * GAP,
      y: 80,
      label: String(v),
      shape: 'rect',
      state: states.get(i) ?? 'default',
      badge: labels.get(i)?.join(' · '),
      sub: nodeAddress(i),
    }));
    const edges: GraphEdgeDatum[] = [];
    for (let i = 0; i + 1 < n; i++)
      edges.push({ id: `c${i}`, from: i, to: i + 1, directed: true, state: 'default' });
    if (m.loopAt >= 0 && n > 0) {
      edges.push({
        id: 'loop',
        from: n - 1,
        to: m.loopAt,
        directed: true,
        state: 'pivot',
        curve: n - 1 === m.loopAt ? -40 : -Math.min(150, 60 + (n - 1 - m.loopAt) * 18),
      });
    } else if (n > 0) {
      nodes.push({
        id: 'null',
        x: 40 + n * GAP,
        y: 80,
        label: '∅',
        state: 'muted',
        sub: 'null',
        badge: labels.get(n)?.join(' · '),
      });
      edges.push({ id: 'cnull', from: n - 1, to: 'null', directed: true, state: 'muted' });
    }
    return { nodes, edges };
  }

  detectCycle(
    m: CycleModel,
  ): OpResult<CycleModel, ListState> & { meet: number | null; start: number | null } {
    const rec = new FrameRecorder<ListState>();
    const snap = (
      note: string,
      line: number,
      ptrs: Record<string, number | null>,
      states: Map<number, VisualState>,
      vars: Vars,
    ) => rec.add({ state: this.drawCycle(m, ptrs, states), note, line, vars });
    const n = m.values.length;
    const val = (i: number | null) => (i === null ? 'null' : m.values[i]);
    snap(
      'Goal: does the list loop back on itself? Two pointers walk it: slow moves 1 node per step, fast moves 2. If there is a loop, fast eventually laps slow and they meet; if not, fast falls off the end.',
      0,
      { 'slow · fast': 0 },
      new Map([[0, 'active']]),
      { slow: val(0), fast: val(0) },
    );
    let slow = 0;
    let fast: number | null = 0;
    let steps = 0;
    let meet: number | null = null;
    while (fast !== null && this.next(m, fast) !== null) {
      steps++;
      slow = this.next(m, slow)!;
      fast = this.next(m, this.next(m, fast)!);
      const same = fast !== null && slow === fast;
      const ptrs: Record<string, number | null> = same
        ? { 'slow · fast': slow }
        : { slow, fast: fast ?? n };
      snap(
        same
          ? `Step ${steps}: slow and fast both land on ${val(slow)} – they met, so the list must contain a cycle.`
          : `Step ${steps}: slow moves 1 → ${val(slow)}; fast moves 2 → ${val(fast)}.`,
        same ? 3 : 2,
        ptrs,
        new Map<number, VisualState>(
          same
            ? [[slow, 'found']]
            : [
                [slow, 'active'],
                ...(fast !== null ? ([[fast, 'compare']] as [number, VisualState][]) : []),
              ],
        ),
        { step: steps, slow: val(slow), fast: val(fast) },
      );
      if (same) {
        meet = slow;
        break;
      }
      if (steps > 4 * n + 4) break;
    }
    if (meet === null) {
      snap(
        `fast reached the end (null) after ${steps} step${steps === 1 ? '' : 's'} – a list with a loop has no end, so there is no cycle.`,
        4,
        { fast: n },
        new Map(),
        { steps, cycle: false },
      );
      return { model: m, frames: rec.frames(), code: CYCLE_CODE, meet: null, start: null };
    }
    // phase 2
    let p = 0;
    let q = meet;
    snap(
      `Phase 2: put p back at the head and q at the meeting point. The distance from the head to the loop start equals the distance from the meeting point forward to the loop start, so moving both 1 step at a time makes them meet exactly there.`,
      5,
      p === q ? { 'p · q': p } : { p, q },
      new Map([
        [p, 'active'],
        [q, 'compare'],
      ]),
      { p: val(p), q: val(q) },
    );
    let guard = 0;
    while (p !== q && guard++ < 2 * n) {
      p = this.next(m, p)!;
      q = this.next(m, q)!;
      snap(
        p === q
          ? `p and q meet at ${val(p)} – this is where the loop begins.`
          : `Move both one step: p → ${val(p)}, q → ${val(q)}.`,
        6,
        p === q ? { 'p · q': p } : { p, q },
        new Map<number, VisualState>(
          p === q
            ? [[p, 'found']]
            : [
                [p, 'active'],
                [q, 'compare'],
              ],
        ),
        { p: val(p), q: val(q) },
      );
    }
    const loopLen = n - p;
    snap(
      `Cycle found: it starts at index ${p} (value ${val(p)}) and has ${loopLen} node${loopLen === 1 ? '' : 's'}. Floyd needs only two pointers – O(1) extra memory – and O(n) time.`,
      7,
      { start: p },
      new Map(
        Array.from(
          { length: loopLen },
          (_, k) => [p + k, k === 0 ? 'found' : 'path'] as [number, VisualState],
        ),
      ),
      { start: val(p), 'loop length': loopLen },
    );
    return { model: m, frames: rec.frames(), code: CYCLE_CODE, meet, start: p };
  }

  // ── merge ─────────────────────────────────────────────────────

  merge(m: MergeModel): OpResult<MergeModel, ListState> & { merged: number[] } {
    const a = [...m.a];
    const b = [...m.b];
    const value = new Map<number, number>();
    const home = new Map<number, { x: number; y: number }>();
    a.forEach((v, i) => {
      value.set(i, v);
      home.set(i, { x: 130 + i * GAP, y: 60 });
    });
    b.forEach((v, j) => {
      value.set(bId(j), v);
      home.set(bId(j), { x: 130 + j * GAP, y: 190 });
    });
    const next = new Map<number, number | null>();
    a.forEach((_, i) => next.set(i, i + 1 < a.length ? i + 1 : null));
    b.forEach((_, j) => next.set(bId(j), j + 1 < b.length ? bId(j + 1) : null));
    next.set(DUMMY, null);
    const merged: number[] = [];
    let pa: number | null = a.length ? 0 : null;
    let pb: number | null = b.length ? bId(0) : null;
    let tail = DUMMY;
    const rec = new FrameRecorder<ListState>();

    const draw = (states: ReadonlyMap<number, VisualState>, hot?: string): ListState => {
      const pos = new Map(home);
      pos.set(DUMMY, { x: 20, y: 330 });
      merged.forEach((id, k) => pos.set(id, { x: 20 + (k + 1) * GAP, y: 330 }));
      const labels = new Map<number, string[]>();
      const tag = (id: number | null, label: string) => {
        if (id !== null) labels.set(id, [...(labels.get(id) ?? []), label]);
      };
      tag(pa, 'a');
      tag(pb, 'b');
      tag(tail, 'tail');
      const nodes: GraphNodeDatum[] = [...pos.keys()].map((id) => ({
        id,
        ...pos.get(id)!,
        label: id === DUMMY ? 'dummy' : String(value.get(id)),
        shape: 'rect',
        state:
          states.get(id) ?? (id === DUMMY ? 'muted' : merged.includes(id) ? 'sorted' : 'default'),
        badge: labels.get(id)?.join(' · '),
      }));
      const edges: GraphEdgeDatum[] = [];
      for (const [from, to] of next) {
        if (to === null) continue;
        const key = `${from}>${to}`;
        edges.push({
          id: key,
          from,
          to,
          directed: true,
          state:
            key === hot ? 'active' : merged.includes(from) || from === DUMMY ? 'sorted' : 'default',
        });
      }
      return { nodes, edges };
    };
    const snap = (
      note: string,
      line: number,
      states: Map<number, VisualState>,
      vars: Vars,
      hot?: string,
    ) => rec.add({ state: draw(states, hot), note, line, vars });

    snap(
      `Goal: merge two sorted lists into one sorted list by re-linking the existing nodes (no copying). A "dummy" node in front of the result means we never special-case an empty result; "tail" is the last node added so far.`,
      0,
      new Map(),
      { a: a.join(' → ') || '∅', b: b.join(' → ') || '∅' },
    );
    while (pa !== null && pb !== null) {
      const va = value.get(pa)!;
      const vb = value.get(pb)!;
      snap(
        `Compare the heads: a = ${va}, b = ${vb}. ${va <= vb ? `${va} ≤ ${vb}` : `${vb} < ${va}`} → the smaller one goes next.`,
        1,
        new Map([
          [pa, 'compare'],
          [pb, 'compare'],
        ]),
        { 'a.value': va, 'b.value': vb },
      );
      const takeA = va <= vb;
      const pick: number = takeA ? pa : pb;
      next.set(tail, pick);
      const key = `${tail}>${pick}`;
      if (takeA) pa = next.get(pa) ?? null;
      else pb = next.get(pb) ?? null;
      merged.push(pick);
      snap(
        `tail.next ← ${value.get(pick)} (re-link the pointer), then advance ${takeA ? 'a' : 'b'} to ${takeA ? (pa === null ? 'null' : value.get(pa)) : pb === null ? 'null' : value.get(pb)}.`,
        takeA ? 2 : 3,
        new Map([[pick, 'new']]),
        { picked: value.get(pick)!, merged: merged.length },
        key,
      );
      tail = pick;
      snap(
        `tail moves to ${value.get(tail)}. Merged so far: ${merged.map((id) => value.get(id)).join(' → ')}.`,
        4,
        new Map([[tail, 'active']]),
        { tail: value.get(tail)! },
      );
    }
    const rest = pa ?? pb;
    if (rest !== null) {
      next.set(tail, rest);
      const restIds: number[] = [];
      for (let r: number | null = rest; r !== null; r = next.get(r) ?? null) restIds.push(r);
      merged.push(...restIds);
      snap(
        `One list is empty, so attach the remainder of the other in one pointer change: tail.next ← ${value.get(rest)}. Those nodes are already sorted.`,
        5,
        new Map(restIds.map((id) => [id, 'new'] as [number, VisualState])),
        { attached: restIds.length },
        `${tail}>${rest}`,
      );
      tail = restIds[restIds.length - 1];
    }
    const values = merged.map((id) => value.get(id)!);
    pa = null;
    pb = null;
    snap(
      `Done: return dummy.next → ${values.join(' → ') || '∅'}. ${a.length + b.length} nodes merged in O(n + m) time with O(1) extra space.`,
      6,
      new Map(merged.map((id) => [id, 'sorted'] as [number, VisualState])),
      { length: values.length },
    );
    return {
      model: m,
      frames: rec.frames() as Frame<ListState>[],
      code: MERGE_CODE,
      merged: values,
    };
  }

  drawMergeStart(m: MergeModel): ListState {
    return this.merge(m).frames[0].state;
  }
}
