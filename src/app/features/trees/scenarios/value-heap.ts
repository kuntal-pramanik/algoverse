import { VisualState } from '../../../shared/visual/visual-state';
import { GraphPanel, treePanel } from '../../../ui/scene-view/scene';

export interface HeapItem {
  readonly id: number;
  readonly value: number;
}

/** Small array heap used by the heap-based interview topics. */
export class ValueHeap {
  readonly items: HeapItem[] = [];

  constructor(readonly kind: 'min' | 'max') {}

  get size(): number {
    return this.items.length;
  }
  get top(): number {
    return this.items[0].value;
  }

  push(item: HeapItem): void {
    const a = this.items;
    a.push(item);
    for (let i = a.length - 1; i > 0;) {
      const p = (i - 1) >> 1;
      if (!this.before(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }

  pop(): HeapItem {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < a.length && this.before(a[c], a[m])) m = c;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }

  panel(
    label: string,
    mark: (item: HeapItem, index: number) => VisualState | undefined,
  ): GraphPanel {
    const a = this.items;
    return treePanel(
      label,
      a.length ? 0 : null,
      (i) => [2 * i + 1, 2 * i + 2].map((c) => (c < a.length ? c : null)),
      (i) => ({ id: a[i].id, label: String(a[i].value), state: mark(a[i], i) ?? 'default' }),
      { yGap: 62 },
    );
  }

  private before(a: HeapItem, b: HeapItem): boolean {
    return this.kind === 'min' ? a.value < b.value : a.value > b.value;
  }
}
