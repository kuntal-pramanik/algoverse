import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BTreeState } from '../../models/tree';
import { KEY_W } from '../../services/b-tree-engine';

/** SVG drawing of a B-tree: each node is a row of key slots; edges leave from the gaps between keys. */
@Component({
  selector: 'btree-view',
  templateUrl: './btree-view.html',
  styleUrl: './btree-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BTreeView {
  readonly state = input.required<BTreeState>();
  readonly minHeight = input(260);

  protected readonly keyW = KEY_W;
  protected readonly viewBox = computed(() => `0 0 ${this.state().width} ${this.state().height}`);
  protected readonly nodes = computed(() =>
    this.state().nodes.map((n) => {
      const w = Math.max(1, n.keys.length) * KEY_W + 8;
      return { n, w, t: `translate(${n.x}px, ${n.y}px)`, cls: `vs-${n.state ?? 'default'}` };
    }),
  );
  protected readonly edges = computed(() =>
    this.state().edges.map((e) => {
      const d = `M ${e.x1} ${e.y1} L ${e.x2} ${e.y2}`;
      return { e, d, css: `path("${d}")` };
    }),
  );
}
