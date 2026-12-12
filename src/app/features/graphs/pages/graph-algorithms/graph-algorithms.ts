import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { CatalogService } from '../../../../core/services/catalog';
import { CounterexampleDto } from '../../../../data/models/counterexample';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import {
  GraphCanvas,
  GraphEdgeDatum,
  GraphNodeDatum,
  NodeId,
} from '../../../../ui/graph-canvas/graph-canvas';
import { CounterexampleCard } from '../../../../ui/counterexample-card/counterexample-card';
import { MatrixGrid } from '../../../../ui/matrix-grid/matrix-grid';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { Select, SelectOption } from '../../../../ui/select/select';
import { GraphAside } from '../../components/graph-aside/graph-aside';
import { GraphBuilder } from '../../components/graph-builder/graph-builder';
import { GraphEditor } from '../../components/graph-editor/graph-editor';
import { GRAPH_ALGORITHMS, GraphAlgorithmId } from '../../models/graph';
import { edgeId } from '../../services/graph-engine';
import { ClickMode, GraphStore } from '../../state/graph-store';

const SHORT: Record<GraphAlgorithmId, string> = {
  bfs: 'BFS',
  dfs: 'DFS',
  dijkstra: 'Dijkstra',
  'bellman-ford': 'Bellman-Ford',
  prim: 'Prim',
  kruskal: 'Kruskal',
  'topological-sort': 'Topo sort',
  'connected-components': 'Components',
  'cycle-detection': 'Cycle',
  bipartite: 'Bipartite',
  'floyd-warshall': 'Floyd-Warshall',
  scc: 'SCC',
  articulation: 'Bridges',
  'max-flow': 'Max flow',
};

@Component({
  selector: 'graph-algorithms-page',
  imports: [
    GraphBuilder,
    CounterexampleCard,
    VisualizerTemplate,
    GraphCanvas,
    SegmentedControl,
    GraphAside,
    GraphEditor,
    MatrixGrid,
    Select,
  ],
  providers: [GraphStore],
  templateUrl: './graph-algorithms.html',
  styleUrl: './graph-algorithms.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphAlgorithmsPage {
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  protected readonly store = inject(GraphStore);

  /** "Watch it fail" input for the current algorithm, if any (e.g. Dijkstra + negative edge). */
  protected readonly counter = computed(() =>
    this.catalog.counterexample(this.catalog.byRoute('graphs/' + this.store.algorithm())?.id ?? ''),
  );

  protected loadCounter(c: CounterexampleDto): void {
    if (c.text !== undefined) this.store.loadCounterexample(c.text);
  }

  /** Route param `:algo`. */
  readonly algo = input<string>('bfs');
  /** Query params `?edges=A-B 4,…&start=A` from a shared link. */
  readonly edgeList = input<string | undefined>(undefined, { alias: 'edges' });
  readonly start = input<string | undefined>(undefined);

  /** Query params that recreate this run (used by "Copy link"). */
  protected readonly share = computed(() => ({
    edges: this.store.edgeText(),
    start: this.store.needsStart() ? this.store.start() : undefined,
  }));

  protected readonly options: SegmentOption<GraphAlgorithmId>[] = GRAPH_ALGORITHMS.map((id) => ({
    id,
    label: SHORT[id],
  }));
  /** How the learner edits the graph: typing an edge list or drawing on a board. */
  protected readonly editMode = signal<'type' | 'draw'>('type');
  protected readonly editModes: SegmentOption<'type' | 'draw'>[] = [
    { id: 'type', label: 'Type edges' },
    { id: 'draw', label: 'Draw' },
  ];
  protected readonly clickModes: SegmentOption<ClickMode>[] = [
    { id: 'start', label: 'Set start' },
    { id: 'target', label: 'Set target' },
  ];

  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Current vertex' },
    { state: 'frontier', label: 'Waiting / candidate' },
    { state: 'visited', label: 'Done / finalized' },
    { state: 'compare', label: 'Being examined' },
    { state: 'path', label: 'Tree / MST edge' },
    { state: 'found', label: 'Route to target' },
    { state: 'removed', label: 'Rejected / cycle' },
  ];

  protected readonly nodes = computed<GraphNodeDatum[]>(() => {
    const view = this.store.view();
    const start = this.store.needsStart() ? this.store.start() : null;
    const target = this.store.supportsTarget() ? this.store.target() : null;
    return this.store.preset().nodes.map((n) => ({
      id: n.id,
      x: n.x,
      y: n.y,
      label: n.id,
      state: view.nodes[n.id] ?? 'default',
      sub: view.subs[n.id],
      badge:
        n.id === start
          ? this.startLabel()
          : n.id === target
            ? this.targetLabel().toLowerCase()
            : undefined,
    }));
  });

  protected readonly edges = computed<GraphEdgeDatum[]>(() => {
    const p = this.store.preset();
    const view = this.store.view();
    const pairs = new Set(p.edges.map((e) => `${e.from}>${e.to}`));
    const flip = !!view.reversed;
    return p.edges.map((e, i) => {
      const id = edgeId(i);
      return {
        id,
        from: flip ? e.to : e.from,
        to: flip ? e.from : e.to,
        label: view.edgeLabels?.[id] ?? (p.weighted ? String(e.w ?? 1) : undefined),
        directed: p.directed,
        state: view.edges[id] ?? 'default',
        curve: p.directed && pairs.has(`${e.to}>${e.from}`) ? 22 : 0,
      };
    });
  });

  protected readonly presetOptions = computed<SelectOption[]>(() =>
    this.store.presets().map((p) => ({ value: p.id, label: p.name })),
  );
  protected readonly nodeOptions = computed<SelectOption[]>(() =>
    this.store.preset().nodes.map((n) => ({ value: String(n.id), label: String(n.id) })),
  );
  protected readonly targetOptions = computed<SelectOption[]>(() => [
    ...(this.store.algorithm() === 'max-flow' ? [] : [{ value: '', label: 'none' }]),
    ...this.nodeOptions().filter((o) => o.value !== String(this.store.start())),
  ]);
  protected readonly startLabel = computed(() =>
    this.store.algorithm() === 'max-flow' ? 'source' : 'start',
  );
  protected readonly targetLabel = computed(() =>
    this.store.algorithm() === 'max-flow' ? 'Sink' : 'Target',
  );

  protected readonly title = computed(
    () => this.catalog.byRoute('graphs/' + this.store.algorithm())?.title,
  );

  constructor() {
    effect(() => {
      const id = this.algo() as GraphAlgorithmId;
      if (GRAPH_ALGORITHMS.includes(id)) this.store.selectAlgorithm(id);
    });
    // a shared link carries its edge list and start vertex in the address
    effect(() => {
      const edges = this.edgeList();
      const start = this.start();
      untracked(() => {
        if (edges) this.store.applyCustom(edges);
        if (start) this.store.setStart(start);
      });
    });
  }

  protected choose(id: GraphAlgorithmId): void {
    void this.router.navigate(['/graphs', id]);
  }

  protected onNode(id: NodeId): void {
    this.store.pickNode(String(id));
  }

  protected onPreset(id: string | undefined): void {
    if (id) this.store.selectPreset(id);
  }

  protected onStart(id: string | undefined): void {
    if (id) this.store.setStart(id);
  }

  protected onTarget(id: string | undefined): void {
    this.store.setTarget(id || null);
  }
}
