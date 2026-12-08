import { Injectable } from '@angular/core';
import { Frame, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum, NodeId } from '../../../ui/graph-canvas/graph-canvas';
import { Item, ListMode, ListModel, ListState, OpResult } from '../models/linear';

type Vars = Record<string, VarValue>;
export const LIST_MAX = 9;
const GAP = 130;
const ROW_Y = 70;
const FLOAT_Y = 200;
const NULL_ID = 'null';

export const LIST_CODE = {
  insertHead: [
    'node ← new Node(value)',
    'node.next ← head',
    '(doubly) head.prev ← node',
    '(circular) tail.next ← node',
    'head ← node',
  ],
  insertAt: [
    'if i = 0: insertHead(value)',
    'curr ← head',
    'repeat i − 1 times: curr ← curr.next',
    'node ← new Node(value)',
    'node.next ← curr.next; (doubly) node.prev ← curr',
    '(doubly) if curr.next: curr.next.prev ← node',
    'curr.next ← node',
  ],
  deleteAt: [
    'if i = 0: head ← head.next  (fix prev / tail)',
    'prev ← head',
    'repeat i − 1 times: prev ← prev.next',
    'target ← prev.next',
    'prev.next ← target.next',
    '(doubly) if target.next: target.next.prev ← prev',
    'free(target)',
  ],
  search: [
    'curr ← head; i ← 0',
    'while curr ≠ null',
    '  if curr.value = target: return i',
    '  curr ← curr.next; i ← i + 1',
    'return −1',
  ],
  reverse: [
    'prev ← null (tail if circular); curr ← head',
    'while curr ≠ null (n times if circular)',
    '  next ← curr.next',
    '  curr.next ← prev; (doubly) curr.prev ← next',
    '  prev ← curr; curr ← next',
    'head ← prev',
  ],
} as const;

/** Mutable pointer structure used while tracing an operation. */
interface Wiring {
  next: Map<number, number | null>;
  prev: Map<number, number | null>;
  head: number | null;
}

interface DrawOpts {
  readonly row: readonly Item[];
  readonly floating?: { readonly item: Item; readonly slot: number };
  readonly states?: ReadonlyMap<number, VisualState>;
  readonly ptrs?: Readonly<Record<string, number | null | undefined>>;
  readonly hot?: ReadonlySet<string>;
}

export const nodeAddress = (id: number): string =>
  '0x' + (0x1a0 + id * 0x20).toString(16).toUpperCase();

/** Frame generators for singly, doubly and circular linked lists. */
@Injectable({ providedIn: 'root' })
export class LinkedListEngine {
  create(mode: ListMode, values: readonly (number | string)[]): ListModel {
    const items = values.slice(0, LIST_MAX).map((value, id) => ({ id, value }));
    return { mode, items, nextId: items.length };
  }

  render(model: ListModel): ListState {
    return this.draw(model.mode, this.wire(model.mode, model.items), {
      row: model.items,
      ptrs: { head: model.items[0]?.id ?? null },
    });
  }

  // ── operations ─────────────────────────────────────────────────

  insertAt(
    model: ListModel,
    index: number,
    value: number | string,
  ): OpResult<ListModel, ListState> {
    const { mode, items } = model;
    const n = items.length;
    if (index === 0) return this.insertHead(model, value);
    const code = LIST_CODE.insertAt;
    const f: Frame<ListState>[] = [];
    const w = this.wire(mode, items);
    const snap = (o: DrawOpts, note: string, line: number, vars: Vars = {}) =>
      f.push({ state: this.draw(mode, w, o), note, line, vars: { n, ...vars } });
    if (n >= LIST_MAX) {
      snap(
        { row: items, ptrs: { head: items[0]?.id ?? null } },
        `⚠ This demo keeps at most ${LIST_MAX} nodes so everything fits on screen.`,
        0,
        { error: true },
      );
      return { model, frames: f, code };
    }
    if (index < 0 || index > n) {
      snap(
        { row: items, ptrs: { head: items[0]?.id ?? null } },
        `⚠ Index ${index} is invalid – it must be between 0 and ${n}.`,
        0,
        { error: true },
      );
      return { model, frames: f, code };
    }
    const node: Item = { id: model.nextId, value };
    const where = index === n ? 'at the tail' : `at index ${index}`;
    snap(
      { row: items, ptrs: { head: items[0].id } },
      `Goal: insert ${value} ${where}. A linked list has no indices in memory – we must walk from head following next pointers to reach node ${index - 1}.`,
      0,
      { i: index, value },
    );
    let curr = 0;
    snap(
      {
        row: items,
        ptrs: { head: items[0].id, curr: items[0].id },
        states: new Map([[items[0].id, 'active']]),
      },
      `curr ← head (${items[0].value}).`,
      1,
      { i: index, steps: 0 },
    );
    for (let k = 1; k <= index - 1; k++) {
      curr = k;
      snap(
        {
          row: items,
          ptrs: { head: items[0].id, curr: items[k].id },
          states: new Map([[items[k].id, 'active']]),
          hot: new Set([`${items[k - 1].id}>${items[k].id}`]),
        },
        `Follow curr.next → curr is now ${items[k].value} (step ${k}).`,
        2,
        { i: index, steps: k },
      );
    }
    const c = items[curr];
    const succ = items[index] ?? null;
    const base = { head: items[0].id, curr: c.id, node: node.id };
    const floating = { item: node, slot: index - 0.5 };
    snap(
      {
        row: items,
        floating,
        ptrs: base,
        states: new Map<number, VisualState>([
          [c.id, 'active'],
          [node.id, 'new'],
        ]),
      },
      `Allocate a new node ${value} at ${nodeAddress(node.id)}. It is not connected to anything yet.`,
      3,
      { i: index, node: nodeAddress(node.id) },
    );
    w.next.set(node.id, succ ? succ.id : mode === 'circular' ? items[0].id : null);
    if (mode === 'doubly') w.prev.set(node.id, c.id);
    snap(
      {
        row: items,
        floating,
        ptrs: base,
        states: new Map<number, VisualState>([
          [c.id, 'active'],
          [node.id, 'new'],
        ]),
        hot: new Set([`${node.id}>${w.next.get(node.id) ?? NULL_ID}`]),
      },
      `node.next ← curr.next (${succ ? succ.value : mode === 'circular' ? `head ${items[0].value}` : 'null'}). Link the new node FIRST so we don't lose the rest of the list.`,
      4,
      { i: index },
    );
    if (mode === 'doubly' && succ) {
      w.prev.set(succ.id, node.id);
      snap(
        {
          row: items,
          floating,
          ptrs: base,
          states: new Map<number, VisualState>([
            [node.id, 'new'],
            [succ.id, 'compare'],
          ]),
          hot: new Set([`${succ.id}<${node.id}`]),
        },
        `${succ.value}.prev ← node: the successor now points back to the new node.`,
        5,
        { i: index },
      );
    }
    w.next.set(c.id, node.id);
    snap(
      {
        row: items,
        floating,
        ptrs: base,
        states: new Map<number, VisualState>([
          [c.id, 'active'],
          [node.id, 'new'],
        ]),
        hot: new Set([`${c.id}>${node.id}`]),
      },
      `curr.next ← node. ${c.value} now points to ${value} – the node is spliced in with just ${mode === 'doubly' ? 'four' : 'two'} pointer changes, no shifting.`,
      6,
      { i: index },
    );
    const row = [...items.slice(0, index), node, ...items.slice(index)];
    snap(
      { row, ptrs: { head: row[0].id }, states: new Map([[node.id, 'new']]) },
      `Done. Walking took ${index - 1} step(s) → O(n) to find the spot, O(1) to link.`,
      6,
      { i: index, n: row.length },
    );
    return { model: { ...model, items: row, nextId: model.nextId + 1 }, frames: f, code };
  }

  insertHead(model: ListModel, value: number | string): OpResult<ListModel, ListState> {
    const { mode, items } = model;
    const code = LIST_CODE.insertHead;
    const f: Frame<ListState>[] = [];
    const w = this.wire(mode, items);
    const n = items.length;
    const head = items[0];
    const snap = (o: DrawOpts, note: string, line: number, vars: Vars = {}) =>
      f.push({ state: this.draw(mode, w, o), note, line, vars: { n, ...vars } });
    if (n >= LIST_MAX) {
      snap(
        { row: items, ptrs: { head: head?.id ?? null } },
        `⚠ This demo keeps at most ${LIST_MAX} nodes so everything fits on screen.`,
        0,
        { error: true },
      );
      return { model, frames: f, code };
    }
    const node: Item = { id: model.nextId, value };
    const floating = { item: node, slot: -0.5 };
    snap(
      { row: items, ptrs: { head: head?.id ?? null } },
      `Goal: insert ${value} at the head. No walking needed – this is the cheapest list insertion, O(1).`,
      0,
    );
    snap(
      {
        row: items,
        floating,
        ptrs: { head: head?.id ?? null, node: node.id },
        states: new Map([[node.id, 'new']]),
      },
      `Allocate node ${value} at ${nodeAddress(node.id)}.`,
      0,
      { node: nodeAddress(node.id) },
    );
    w.next.set(node.id, head ? head.id : mode === 'circular' ? node.id : null);
    snap(
      {
        row: items,
        floating,
        ptrs: { head: head?.id ?? null, node: node.id },
        states: new Map([[node.id, 'new']]),
        hot: new Set([`${node.id}>${w.next.get(node.id) ?? NULL_ID}`]),
      },
      head
        ? `node.next ← head: ${value} now points to the old first node ${head.value}.`
        : `The list was empty, so node.next ← ${mode === 'circular' ? 'itself (a one-node ring)' : 'null'}.`,
      1,
    );
    if (mode === 'doubly' && head) {
      w.prev.set(head.id, node.id);
      w.prev.set(node.id, null);
      snap(
        {
          row: items,
          floating,
          ptrs: { head: head.id, node: node.id },
          states: new Map([[node.id, 'new']]),
          hot: new Set([`${head.id}<${node.id}`]),
        },
        `head.prev ← node: ${head.value} points back to the new node.`,
        2,
      );
    }
    if (mode === 'circular' && head) {
      const tail = items[n - 1];
      w.next.set(tail.id, node.id);
      snap(
        {
          row: items,
          floating,
          ptrs: { head: head.id, node: node.id, tail: tail.id },
          states: new Map<number, VisualState>([
            [node.id, 'new'],
            [tail.id, 'active'],
          ]),
          hot: new Set([`${tail.id}>${node.id}`]),
        },
        `tail.next ← node: the last node ${tail.value} must point to the new first node to keep the ring closed.`,
        3,
      );
    }
    const row = [node, ...items];
    snap(
      { row, ptrs: { head: node.id }, states: new Map([[node.id, 'new']]) },
      `head ← node. ${value} is the new first element.`,
      4,
      { n: row.length },
    );
    return { model: { ...model, items: row, nextId: model.nextId + 1 }, frames: f, code };
  }

  deleteAt(model: ListModel, index: number, intro?: string): OpResult<ListModel, ListState> {
    const { mode, items } = model;
    const code = LIST_CODE.deleteAt;
    const n = items.length;
    const f: Frame<ListState>[] = [];
    const w = this.wire(mode, items);
    const snap = (o: DrawOpts, note: string, line: number, vars: Vars = {}) =>
      f.push({ state: this.draw(mode, w, o), note, line, vars: { n, ...vars } });
    if (!n || index < 0 || index >= n) {
      snap(
        { row: items, ptrs: { head: items[0]?.id ?? null } },
        n
          ? `⚠ Index ${index} is invalid – it must be between 0 and ${n - 1}.`
          : '⚠ The list is empty – nothing to delete.',
        0,
        { error: true },
      );
      return { model, frames: f, code };
    }
    const target = items[index];
    snap(
      { row: items, ptrs: { head: items[0].id } },
      intro ??
        `Goal: delete node ${index} (${target.value}). We need the node BEFORE it, because that is the pointer we have to change.`,
      index === 0 ? 0 : 1,
      { i: index },
    );
    const rest = items.filter((_, k) => k !== index);
    if (index === 0) {
      const newHead = items[1] ?? null;
      snap(
        { row: items, ptrs: { head: target.id }, states: new Map([[target.id, 'removed']]) },
        `Deleting the head is O(1): simply move head to the second node.`,
        0,
      );
      if (mode === 'doubly' && newHead) w.prev.set(newHead.id, null);
      if (mode === 'circular' && newHead) w.next.set(items[n - 1].id, newHead.id);
      snap(
        {
          row: rest,
          floating: { item: target, slot: -0.5 },
          ptrs: { head: newHead?.id ?? null },
          states: new Map([[target.id, 'removed']]),
        },
        `head ← head.next (${newHead ? newHead.value : 'null'})${mode === 'circular' && newHead ? ', and tail.next now skips the old head' : ''}. ${target.value} is unreachable.`,
        0,
      );
    } else {
      let p = 0;
      snap(
        {
          row: items,
          ptrs: { head: items[0].id, prev: items[0].id },
          states: new Map([[items[0].id, 'active']]),
        },
        `prev ← head (${items[0].value}).`,
        1,
      );
      for (let k = 1; k <= index - 1; k++) {
        p = k;
        snap(
          {
            row: items,
            ptrs: { head: items[0].id, prev: items[k].id },
            states: new Map([[items[k].id, 'active']]),
          },
          `prev ← prev.next (${items[k].value}).`,
          2,
          { steps: k },
        );
      }
      const pv = items[p];
      const succ = items[index + 1] ?? null;
      const succId = succ ? succ.id : mode === 'circular' ? items[0].id : null;
      snap(
        {
          row: items,
          ptrs: { head: items[0].id, prev: pv.id, target: target.id },
          states: new Map<number, VisualState>([
            [pv.id, 'active'],
            [target.id, 'removed'],
          ]),
        },
        `target ← prev.next = ${target.value}.`,
        3,
      );
      w.next.set(pv.id, succId);
      snap(
        {
          row: rest,
          floating: { item: target, slot: index - 0.5 },
          ptrs: { head: items[0].id, prev: pv.id, target: target.id },
          states: new Map<number, VisualState>([
            [pv.id, 'active'],
            [target.id, 'removed'],
          ]),
          hot: new Set([`${pv.id}>${succId ?? NULL_ID}`]),
        },
        `prev.next ← target.next: ${pv.value} now skips over ${target.value} straight to ${succ ? succ.value : mode === 'circular' ? 'the head' : 'null'}.`,
        4,
      );
      if (mode === 'doubly' && succ) {
        w.prev.set(succ.id, pv.id);
        snap(
          {
            row: rest,
            floating: { item: target, slot: index - 0.5 },
            ptrs: { head: items[0].id, prev: pv.id },
            states: new Map([[target.id, 'removed']]),
            hot: new Set([`${succ.id}<${pv.id}`]),
          },
          `${succ.value}.prev ← prev: the backward link skips the target too.`,
          5,
        );
      }
    }
    w.next.delete(target.id);
    w.prev.delete(target.id);
    snap(
      { row: rest, ptrs: { head: rest[0]?.id ?? null } },
      `free(${target.value}). The list now has ${rest.length} node(s). Nothing had to shift in memory.`,
      6,
      { removed: target.value as VarValue, n: rest.length },
    );
    return { model: { ...model, items: rest }, frames: f, code };
  }

  deleteValue(model: ListModel, value: number | string): OpResult<ListModel, ListState> {
    const search = this.search(model, value);
    const idx = model.items.findIndex((i) => i.value === value);
    if (idx < 0) return search;
    const del = this.deleteAt(model, idx, `Found ${value} at position ${idx} – now unlink it.`);
    return { model: del.model, frames: [...search.frames, ...del.frames], code: del.code };
  }

  search(model: ListModel, value: number | string): OpResult<ListModel, ListState> {
    const { mode, items } = model;
    const code = LIST_CODE.search;
    const f: Frame<ListState>[] = [];
    const w = this.wire(mode, items);
    const head = items[0]?.id ?? null;
    const snap = (o: DrawOpts, note: string, line: number, vars: Vars = {}) =>
      f.push({ state: this.draw(mode, w, o), note, line, vars: { target: value, ...vars } });
    snap(
      { row: items, ptrs: { head } },
      `Goal: find ${value}. We can only move forward along next pointers, so search is a walk from the head – O(n).`,
      0,
    );
    const seen = new Map<number, VisualState>();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const hit = it.value === value;
      snap(
        {
          row: items,
          ptrs: { head, curr: it.id },
          states: new Map([...seen, [it.id, hit ? 'found' : 'compare']]),
        },
        `curr = ${it.value} (i = ${i}). ${hit ? `Match! Return ${i}.` : `${it.value} ≠ ${value}, follow next.`}`,
        hit ? 2 : 3,
        { i, curr: it.value },
      );
      if (hit) return { model, frames: f, code };
      seen.set(it.id, 'visited');
    }
    snap(
      { row: items, ptrs: { head, curr: null }, states: seen },
      `curr reached ${mode === 'circular' ? 'the head again' : 'null'} – ${value} is not in the list. Return −1.`,
      4,
      { result: -1 },
    );
    return { model, frames: f, code };
  }

  reverse(model: ListModel): OpResult<ListModel, ListState> {
    const { mode, items } = model;
    const code = LIST_CODE.reverse;
    const f: Frame<ListState>[] = [];
    const w = this.wire(mode, items);
    const n = items.length;
    const snap = (o: DrawOpts, note: string, line: number, vars: Vars = {}) =>
      f.push({ state: this.draw(mode, w, o), note, line, vars: { n, ...vars } });
    const head0 = items[0]?.id ?? null;
    snap(
      { row: items, ptrs: { head: head0 } },
      `Goal: reverse the list in place by flipping every pointer – three helper pointers prev, curr and next do the job.`,
      0,
    );
    if (n < 2) {
      snap(
        { row: items, ptrs: { head: head0 } },
        'A list with fewer than two nodes is already its own reverse.',
        5,
      );
      return { model, frames: f, code };
    }
    let prev: number | null = mode === 'circular' ? items[n - 1].id : null;
    let curr: number | null = items[0].id;
    const done = new Map<number, VisualState>();
    snap(
      { row: items, ptrs: { head: head0, prev, curr } },
      `prev ← ${mode === 'circular' ? 'tail' : 'null'}, curr ← head.`,
      0,
    );
    for (let k = 0; k < n && curr !== null; k++) {
      const next: number | null = w.next.get(curr) ?? null;
      snap(
        {
          row: items,
          ptrs: { head: head0, prev, curr, next },
          states: new Map([...done, [curr, 'active']]),
        },
        `next ← curr.next: remember ${this.val(items, next)} before we overwrite the pointer.`,
        2,
        { curr: this.val(items, curr) },
      );
      w.next.set(curr, prev);
      if (mode === 'doubly') w.prev.set(curr, next);
      done.set(curr, 'sorted');
      snap(
        {
          row: items,
          ptrs: { head: head0, prev, curr, next },
          states: new Map([...done, [curr, 'swap']]),
          hot: new Set([`${curr}>${prev ?? NULL_ID}`]),
        },
        `curr.next ← prev: ${this.val(items, curr)} now points back to ${this.val(items, prev)}.`,
        3,
        { curr: this.val(items, curr) },
      );
      prev = curr;
      curr = next;
      snap(
        { row: items, ptrs: { head: head0, prev, curr }, states: done },
        `Advance: prev ← ${this.val(items, prev)}, curr ← ${this.val(items, curr)}.`,
        4,
      );
    }
    const row = [...items].reverse();
    snap(
      { row, ptrs: { head: row[0].id }, states: done },
      `head ← prev (${row[0].value}). Reversed with ${n} pointer flips: O(n) time, O(1) extra space.`,
      5,
    );
    return { model: { ...model, items: row }, frames: f, code };
  }

  // ── wiring & drawing ───────────────────────────────────────────

  private val(items: readonly Item[], id: number | null): string {
    if (id === null) return 'null';
    return String(items.find((i) => i.id === id)?.value ?? '?');
  }

  wire(mode: ListMode, items: readonly Item[]): Wiring {
    const next = new Map<number, number | null>();
    const prev = new Map<number, number | null>();
    items.forEach((it, i) => {
      next.set(it.id, items[i + 1]?.id ?? (mode === 'circular' ? items[0].id : null));
      if (mode === 'doubly') prev.set(it.id, items[i - 1]?.id ?? null);
    });
    return { next, prev, head: items[0]?.id ?? null };
  }

  private draw(mode: ListMode, w: Wiring, o: DrawOpts): ListState {
    const pos = new Map<NodeId, { x: number; y: number }>();
    o.row.forEach((it, i) => pos.set(it.id, { x: 40 + i * GAP, y: ROW_Y }));
    if (o.floating) pos.set(o.floating.item.id, { x: 40 + o.floating.slot * GAP, y: FLOAT_Y });
    const showNull = mode !== 'circular' || o.row.length === 0;
    if (showNull) pos.set(NULL_ID, { x: 40 + o.row.length * GAP, y: ROW_Y });

    const labels = new Map<NodeId, string[]>();
    for (const [label, id] of Object.entries(o.ptrs ?? {})) {
      if (id === undefined) continue;
      const key: NodeId = id === null ? NULL_ID : id;
      if (!pos.has(key)) continue;
      labels.set(key, [...(labels.get(key) ?? []), label]);
    }
    const all = o.floating ? [...o.row, o.floating.item] : [...o.row];
    const nodes: GraphNodeDatum[] = all.map((it) => ({
      id: it.id,
      ...pos.get(it.id)!,
      label: String(it.value),
      shape: 'rect',
      state: o.states?.get(it.id) ?? 'default',
      badge: labels.get(it.id)?.join(' · '),
      sub: nodeAddress(it.id),
    }));
    if (showNull) {
      nodes.push({
        id: NULL_ID,
        ...pos.get(NULL_ID)!,
        label: '∅',
        state: 'muted',
        badge: labels.get(NULL_ID)?.join(' · '),
        sub: 'null',
      });
    }

    const edges: GraphEdgeDatum[] = [];
    const curveFor = (a: NodeId, b: NodeId, base: number) => {
      const pa = pos.get(a)!;
      const pb = pos.get(b)!;
      return Math.abs(pb.x - pa.x) > GAP * 1.2 && pa.y === pb.y ? 60 : base;
    };
    for (const it of all) {
      const nx = w.next.get(it.id);
      if (nx === undefined) continue;
      const to: NodeId = nx === null ? NULL_ID : nx;
      if (!pos.has(to)) continue;
      const key = `${it.id}>${to}`;
      edges.push({
        id: key,
        from: it.id,
        to,
        directed: true,
        state: o.hot?.has(key) ? 'active' : 'default',
        curve: curveFor(it.id, to, mode === 'doubly' ? 14 : 0),
      });
      if (mode === 'doubly') {
        const pv = w.prev.get(it.id);
        if (pv === undefined || pv === null || !pos.has(pv)) continue;
        const pk = `${it.id}<${pv}`;
        edges.push({
          id: pk,
          from: it.id,
          to: pv,
          directed: true,
          dashed: true,
          state: o.hot?.has(pk) ? 'active' : 'muted',
          curve: curveFor(it.id, pv, 14),
        });
      }
    }
    // doubly prev edges were added inside the loop only when next exists – add remaining
    if (mode === 'doubly') {
      for (const it of all) {
        if (w.next.get(it.id) !== undefined) continue;
        const pv = w.prev.get(it.id);
        if (pv === undefined || pv === null || !pos.has(pv)) continue;
        const pk = `${it.id}<${pv}`;
        edges.push({
          id: pk,
          from: it.id,
          to: pv,
          directed: true,
          dashed: true,
          state: o.hot?.has(pk) ? 'active' : 'muted',
          curve: 14,
        });
      }
    }
    return { nodes, edges };
  }
}
