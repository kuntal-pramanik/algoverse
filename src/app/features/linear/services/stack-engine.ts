import { Injectable } from '@angular/core';
import { Frame, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { Item, OpResult, StackItemView, StackModel, StackState } from '../models/linear';

type Vars = Record<string, VarValue>;
export const STACK_CAPACITY = 8;

export const STACK_CODE = {
  push: ['if top = capacity − 1: error "stack overflow"', 'top ← top + 1', 'stack[top] ← value'],
  pop: [
    'if top = −1: error "stack underflow"',
    'value ← stack[top]',
    'top ← top − 1',
    'return value',
  ],
  peek: ['if top = −1: error "stack is empty"', 'return stack[top]   ▸ no removal'],
  clear: ['while top ≥ 0', '  top ← top − 1', 'stack is empty'],
  balanced: [
    'for ch in expression',
    '  if ch is an opener ( [ {: push(ch)',
    '  else if ch is a closer ) ] }',
    '    if empty or pop() ≠ partner(ch): return false',
    'return stack is empty',
  ],
} as const;

const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

/** Frame generators for stack operations (LIFO). */
@Injectable({ providedIn: 'root' })
export class StackEngine {
  create(values: readonly (number | string)[], capacity = STACK_CAPACITY): StackModel {
    const items = values.slice(0, capacity).map((value, id) => ({ id, value }));
    return { items, nextId: items.length, capacity };
  }

  push(model: StackModel, value: number | string): OpResult<StackModel, StackState> {
    const code = STACK_CODE.push;
    const f: Frame<StackState>[] = [];
    const top = model.items.length - 1;
    const snap = (items: readonly StackItemView[], note: string, line: number, vars: Vars = {}) =>
      f.push({
        state: { items, capacity: model.capacity },
        note,
        line,
        vars: { capacity: model.capacity, ...vars },
      });
    snap(
      model.items,
      `Goal: push ${value}. A stack only lets us add or remove at the top – like a pile of plates.`,
      0,
      { top, value },
    );
    if (top === model.capacity - 1) {
      snap(
        mark(model.items, top, 'removed'),
        `⚠ Stack overflow: top = ${top} = capacity − 1, there is no room for ${value}.`,
        0,
        { top, error: true },
      );
      return { model, frames: f, code };
    }
    snap(
      model.items,
      `top = ${top} < ${model.capacity - 1}, so there is space. Move top up: top ← ${top} + 1 = ${top + 1}.`,
      1,
      { top: top + 1 },
    );
    const item: Item = { id: model.nextId, value };
    const items = [...model.items, item];
    snap(
      mark(items, top + 1, 'new'),
      `Write ${value} at stack[${top + 1}]. It is now the top – the next pop returns it. O(1).`,
      2,
      { top: top + 1, size: items.length },
    );
    return { model: { ...model, items, nextId: model.nextId + 1 }, frames: f, code };
  }

  pop(model: StackModel): OpResult<StackModel, StackState> {
    const code = STACK_CODE.pop;
    const f: Frame<StackState>[] = [];
    const top = model.items.length - 1;
    const snap = (items: readonly StackItemView[], note: string, line: number, vars: Vars = {}) =>
      f.push({
        state: { items, capacity: model.capacity },
        note,
        line,
        vars: { capacity: model.capacity, ...vars },
      });
    snap(
      model.items,
      'Goal: pop. Only the top element can leave – the last one pushed is the first one out (LIFO).',
      0,
      { top },
    );
    if (top < 0) {
      snap([], '⚠ Stack underflow: top = −1, the stack is empty so there is nothing to pop.', 0, {
        top,
        error: true,
      });
      return { model, frames: f, code };
    }
    const value = model.items[top].value;
    snap(mark(model.items, top, 'active'), `Read the top: stack[${top}] = ${value}.`, 1, {
      top,
      value,
    });
    snap(
      mark(model.items, top, 'removed'),
      `Move top down: top ← ${top} − 1 = ${top - 1}. ${value} is no longer part of the stack.`,
      2,
      { top: top - 1, value },
    );
    const items = model.items.slice(0, -1);
    snap(
      items.length ? mark(items, items.length - 1, 'active') : items,
      `Returned ${value}. ${items.length ? `New top is ${items[items.length - 1].value}.` : 'The stack is now empty.'} O(1).`,
      3,
      { top: top - 1, returned: value, size: items.length },
    );
    return { model: { ...model, items }, frames: f, code };
  }

  peek(model: StackModel): OpResult<StackModel, StackState> {
    const code = STACK_CODE.peek;
    const top = model.items.length - 1;
    const state = (items: readonly StackItemView[]) => ({ items, capacity: model.capacity });
    const frames: Frame<StackState>[] = [
      {
        state: state(model.items),
        note: 'Goal: look at the top element without removing it.',
        line: 0,
        vars: { top },
      },
    ];
    if (top < 0)
      frames.push({
        state: state([]),
        note: '⚠ The stack is empty, there is no top to peek at.',
        line: 0,
        vars: { top, error: true },
      });
    else
      frames.push({
        state: state(mark(model.items, top, 'found')),
        note: `stack[${top}] = ${model.items[top].value}. The stack is unchanged.`,
        line: 1,
        vars: { top, peek: model.items[top].value },
      });
    return { model, frames, code };
  }

  clear(model: StackModel): OpResult<StackModel, StackState> {
    const code = STACK_CODE.clear;
    const frames: Frame<StackState>[] = [
      {
        state: { items: model.items, capacity: model.capacity },
        note: `Goal: empty the stack by popping until top = −1 (${model.items.length} pops).`,
        line: 0,
        vars: { top: model.items.length - 1 },
      },
    ];
    for (let top = model.items.length - 1; top >= 0; top--) {
      frames.push({
        state: {
          items: mark(model.items.slice(0, top + 1), top, 'removed'),
          capacity: model.capacity,
        },
        note: `Pop ${model.items[top].value}; top ← ${top - 1}.`,
        line: 1,
        vars: { top: top - 1 },
      });
    }
    frames.push({
      state: { items: [], capacity: model.capacity },
      note: 'The stack is empty.',
      line: 2,
      vars: { top: -1 },
    });
    return { model: { ...model, items: [] }, frames, code };
  }

  /** Classic stack application: are the brackets balanced? Model is unchanged. */
  balanced(model: StackModel, text: string): OpResult<StackModel, StackState> {
    const code = STACK_CODE.balanced;
    const frames: Frame<StackState>[] = [];
    const cap = Math.max(model.capacity, text.length);
    let stack: StackItemView[] = [];
    let id = 10_000;
    const snap = (
      index: number,
      note: string,
      line: number,
      verdict?: 'ok' | 'bad',
      vars: Vars = {},
    ) =>
      frames.push({
        state: { items: stack, capacity: cap, scan: { text, index, verdict } },
        note,
        line,
        vars: { depth: stack.length, ...vars },
      });
    snap(
      -1,
      `Goal: check "${text}". Every closer must match the most recent unmatched opener – exactly what a stack remembers.`,
      0,
    );
    let verdict: 'ok' | 'bad' | undefined;
    for (let i = 0; i < text.length && !verdict; i++) {
      const ch = text[i];
      if ('([{'.includes(ch)) {
        stack = [
          ...stack.map((s) => ({ ...s, state: undefined })),
          { id: id++, value: ch, state: 'new' },
        ];
        snap(
          i,
          `'${ch}' opens a group → push it; we will need a matching '${ch === '(' ? ')' : ch === '[' ? ']' : '}'}' later.`,
          1,
          undefined,
          { i, ch },
        );
      } else if (ch in PAIRS) {
        const top = stack.at(-1);
        if (!top) {
          verdict = 'bad';
          snap(
            i,
            `'${ch}' closes a group but the stack is empty – there is no opener to match. Not balanced.`,
            3,
            verdict,
            { i, ch },
          );
        } else if (top.value !== PAIRS[ch]) {
          stack = mark(stack, stack.length - 1, 'removed');
          verdict = 'bad';
          snap(
            i,
            `'${ch}' needs '${PAIRS[ch]}' but the top is '${top.value}'. Mismatch → not balanced.`,
            3,
            verdict,
            { i, ch, top: String(top.value) },
          );
        } else {
          stack = mark(stack, stack.length - 1, 'found');
          snap(i, `'${ch}' matches the top '${top.value}' → pop it.`, 3, undefined, { i, ch });
          stack = stack.slice(0, -1);
          snap(
            i,
            `Popped. ${stack.length} opener${stack.length === 1 ? '' : 's'} still waiting.`,
            3,
            undefined,
            { i },
          );
        }
      } else {
        snap(i, `'${ch}' is not a bracket – skip it.`, 0, undefined, { i, ch });
      }
    }
    if (!verdict) {
      verdict = stack.length ? 'bad' : 'ok';
      snap(
        text.length,
        stack.length
          ? `End of input but ${stack.length} opener(s) were never closed → not balanced.`
          : 'End of input and the stack is empty → every bracket was matched. Balanced ✓',
        4,
        verdict,
      );
    }
    frames.push({
      state: { items: model.items, capacity: model.capacity, scan: { text, index: -1, verdict } },
      note: `Result: ${verdict === 'ok' ? 'balanced' : 'NOT balanced'}. (Your own stack is shown again – the check used a temporary one.)`,
      line: 4,
      vars: { balanced: verdict === 'ok' },
    });
    return { model, frames, code };
  }
}

function mark<T extends Item>(
  items: readonly T[],
  index: number,
  state: VisualState,
): StackItemView[] {
  return items.map((it, i) => ({
    id: it.id,
    value: it.value,
    state: i === index ? state : undefined,
  }));
}
