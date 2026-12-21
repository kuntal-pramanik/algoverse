import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  viewChild,
} from '@angular/core';
import { CallNode, CallSnapshot, callStatus } from '../../shared/player/calls';
import { layoutTree } from '../../shared/geometry/tree-layout';

/** Trees bigger than this are summarised instead of drawn (the stack is always shown). */
export const MAX_TREE_NODES = 160;

const X_GAP = 50;
const Y_GAP = 46;
const PAD = 26;
/** A tree slightly wider than its panel shrinks down to this scale before it starts to scroll. */
const MIN_SCALE = 0.75;

/**
 * Call stack + recursion tree for recursive algorithms. Presentational: the snapshot of the
 * current frame comes in; the running call is highlighted and kept in view.
 */
@Component({
  selector: 'call-tree',
  templateUrl: './call-tree.html',
  styleUrl: './call-tree.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CallTree {
  readonly calls = input.required<CallSnapshot>();

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  /** Stack, innermost (running) call first. */
  protected readonly stack = computed(() => {
    const s = this.calls();
    return [...s.stack].reverse().map((id, i) => ({ node: s.nodes[id], running: i === 0 }));
  });

  protected readonly tooBig = computed(() => this.calls().size > MAX_TREE_NODES);

  protected readonly tree = computed(() => {
    const s = this.calls();
    if (!s.size || this.tooBig()) return undefined;
    const nodes = s.nodes.slice(0, s.size);
    const kids = new Map<number, CallNode[]>();
    for (const n of nodes) {
      if (n.parent === null) continue;
      kids.set(n.parent, [...(kids.get(n.parent) ?? []), n]);
    }
    const pos = layoutTree(
      nodes[0],
      (n) => kids.get(n.id) ?? [],
      (n) => n.id,
      { xGap: X_GAP, yGap: Y_GAP, pad: PAD },
    );
    const placed = nodes
      .filter((n) => pos.has(n.id))
      .map((n) => {
        const p = pos.get(n.id)!;
        const status = callStatus(s, n.id);
        return {
          id: n.id,
          x: p.x,
          y: p.y,
          short: n.short,
          title: n.result !== undefined && status === 'done' ? `${n.label} → ${n.result}` : n.label,
          status,
          cls:
            status === 'running'
              ? 'vs-active'
              : status === 'waiting'
                ? 'vs-frontier'
                : 'vs-visited',
        };
      });
    const edges = nodes
      .filter((n) => n.parent !== null && pos.has(n.id) && pos.has(n.parent))
      .map((n) => ({
        id: n.id,
        from: pos.get(n.parent!)!,
        to: pos.get(n.id)!,
        live: s.stack.includes(n.id),
      }));
    const width = Math.max(...placed.map((p) => p.x)) + PAD;
    const height = Math.max(...placed.map((p) => p.y)) + PAD;
    return { placed, edges, width, height, minWidth: Math.round(width * MIN_SCALE) };
  });

  constructor() {
    // keep the running call horizontally in view (without moving the page)
    afterRenderEffect(() => {
      const t = this.tree();
      const el = this.scroller()?.nativeElement;
      const running = t?.placed.find((p) => p.status === 'running');
      if (!el || !running || el.scrollWidth <= el.clientWidth) return;
      const scale = el.scrollWidth / t!.width;
      const target = running.x * scale - el.clientWidth / 2;
      if (Math.abs(el.scrollLeft - target) > el.clientWidth / 3)
        el.scrollLeft = Math.max(0, target);
    });
  }
}
