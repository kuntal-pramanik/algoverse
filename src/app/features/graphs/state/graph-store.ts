import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { GRAPH_PRESETS, GraphPreset } from '../../../data/mocks/graphs';
import { StepPlayer } from '../../../shared/player/step-player';
import { DEFAULT_PRESET, GraphAlgorithmId, GraphState, NEEDS_START } from '../models/graph';
import { GraphEngine } from '../services/graph-engine';
import { CUSTOM_PRESET_ID, GraphParser, incompatibility } from '../services/graph-parser';
import { checkDijkstra, describeCheck } from '../services/negative-check';

/** Algorithms that can highlight a route to a target vertex. */
export const SUPPORTS_TARGET: readonly GraphAlgorithmId[] = [
  'bfs',
  'dfs',
  'dijkstra',
  'bellman-ford',
  'max-flow',
];

export type ClickMode = 'start' | 'target';

const EMPTY_STATE: GraphState = {
  nodes: {},
  edges: {},
  subs: {},
  structure: { label: '', items: [] },
  table: [],
  columns: ['node', 'value', 'parent'],
};

/** Page-scoped state for the graph algorithms visualizer. */
@Injectable()
export class GraphStore {
  private readonly engine = inject(GraphEngine);
  private readonly parser = inject(GraphParser);

  readonly player = new StepPlayer<GraphState>();

  private readonly _algorithm = signal<GraphAlgorithmId>('bfs');
  private readonly _presetId = signal(DEFAULT_PRESET.bfs);
  private readonly _custom = signal<GraphPreset | null>(null);
  private readonly _start = signal('A');
  private readonly _target = signal<string | null>(null);
  private readonly _clickMode = signal<ClickMode>('start');
  private readonly _error = signal('');
  /** "Watch it fail": run Dijkstra on a negative-weight graph on purpose. */
  private readonly _failDemo = signal(false);

  readonly algorithm = this._algorithm.asReadonly();
  readonly presetId = this._presetId.asReadonly();
  readonly start = this._start.asReadonly();
  readonly target = this._target.asReadonly();
  readonly clickMode = this._clickMode.asReadonly();
  readonly error = this._error.asReadonly();
  readonly custom = this._custom.asReadonly();
  readonly failDemo = this._failDemo.asReadonly();

  readonly info = computed(() => this.engine.info(this._algorithm()));
  readonly needsStart = computed(() => NEEDS_START.includes(this._algorithm()));
  readonly supportsTarget = computed(() => SUPPORTS_TARGET.includes(this._algorithm()));

  /** Presets that make sense for the current algorithm (+ the user's graph if compatible). */
  readonly presets = computed<GraphPreset[]>(() => {
    const algo = this._algorithm();
    const list = GRAPH_PRESETS.filter((p) => p.algorithms.includes(algo));
    const custom = this._custom();
    const allowed = custom && (!incompatibility(algo, custom) || this._failDemo());
    return allowed ? [custom, ...list] : list;
  });

  readonly preset = computed<GraphPreset>(() => {
    const id = this._presetId();
    const custom = this._custom();
    if (id === CUSTOM_PRESET_ID && custom) return custom;
    return GRAPH_PRESETS.find((p) => p.id === id) ?? GRAPH_PRESETS[0];
  });

  /** Edge list of the current graph, used to prefill the editor. */
  readonly edgeText = computed(() => this.parser.format(this.preset()));
  readonly view = computed<GraphState>(() => this.player.current()?.state ?? EMPTY_STATE);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(true);
  }

  selectAlgorithm(id: GraphAlgorithmId): void {
    if (id === this._algorithm()) return;
    this._algorithm.set(id);
    this._error.set('');
    this.endFailDemo();
    const current = this.preset();
    const ok = current.algorithms.includes(id) && !incompatibility(id, current);
    if (!ok) this.usePreset(DEFAULT_PRESET[id]);
    else if (id === 'max-flow' && !this._target())
      this._target.set(this.defaultSink(this.preset()));
    if (!this.supportsTarget()) this._target.set(null);
    if (!this.needsStart()) this._clickMode.set('start');
    this.rebuild(true);
  }

  selectPreset(id: string): void {
    this._error.set('');
    this.endFailDemo();
    this.usePreset(id);
    this.rebuild(true);
  }

  setStart(id: string): void {
    if (!this.preset().nodes.some((n) => n.id === id)) return;
    this._start.set(id);
    if (this._target() === id) this._target.set(null);
    this.rebuild(true);
  }

  setTarget(id: string | null): void {
    if (id !== null && (!this.preset().nodes.some((n) => n.id === id) || id === this._start()))
      return;
    this._target.set(id);
    this.rebuild(true);
  }

  setClickMode(mode: ClickMode): void {
    this._clickMode.set(mode);
  }

  /** Canvas click: assign start or target depending on the click mode. */
  pickNode(id: string): void {
    if (this._clickMode() === 'target' && this.supportsTarget()) this.setTarget(id);
    else if (this.needsStart()) this.setStart(id);
  }

  /**
   * Parses the user's edge list; returns true when the graph was accepted. `positions` (from the
   * graph drawing board) keeps the vertices where the user placed them instead of a circle.
   */
  applyCustom(
    text: string,
    positions?: Readonly<Record<string, { readonly x: number; readonly y: number }>>,
  ): boolean {
    this.endFailDemo();
    const result = this.parser.parse(text);
    if (!result.ok) {
      this._error.set(result.error);
      return false;
    }
    const why = incompatibility(this._algorithm(), result.preset);
    if (why) {
      this._error.set(why);
      return false;
    }
    this._error.set('');
    const preset = positions
      ? {
          ...result.preset,
          name: 'Your drawing',
          nodes: result.preset.nodes.map((n) => ({ ...n, ...(positions[n.id] ?? {}) })),
        }
      : result.preset;
    this._custom.set(preset);
    this.usePreset(CUSTOM_PRESET_ID);
    this.rebuild(true);
    return true;
  }

  run(): void {
    this.rebuild(true);
  }

  /**
   * Loads a graph the current algorithm cannot handle correctly (e.g. Dijkstra with a negative
   * edge) and runs it anyway; the last step then compares the result with the true answer.
   */
  loadCounterexample(text: string): boolean {
    const result = this.parser.parse(text);
    if (!result.ok) {
      this._error.set(result.error);
      return false;
    }
    this._error.set('');
    this._failDemo.set(true);
    this._custom.set(result.preset);
    this.usePreset(CUSTOM_PRESET_ID);
    this.rebuild(true);
    return true;
  }

  private endFailDemo(): void {
    if (!this._failDemo()) return;
    this._failDemo.set(false);
    const custom = this._custom();
    // a graph that was only allowed for the demo is dropped
    if (custom && incompatibility(this._algorithm(), custom)) {
      this._custom.set(null);
      if (this._presetId() === CUSTOM_PRESET_ID) this.usePreset(DEFAULT_PRESET[this._algorithm()]);
    }
  }

  private usePreset(id: string): void {
    this._presetId.set(id);
    const p = this.preset();
    this._start.set(p.start);
    this._target.set(this._algorithm() === 'max-flow' ? this.defaultSink(p) : null);
  }

  /** Sink for max-flow: the preset's sink, else the last vertex. */
  private defaultSink(p: GraphPreset): string | null {
    const sink = p.sink ?? p.nodes.at(-1)?.id ?? null;
    return sink && sink !== p.start ? sink : null;
  }

  private rebuild(autoplay: boolean): void {
    const frames = this.engine.generate(
      this._algorithm(),
      this.preset(),
      this._start(),
      this.supportsTarget() ? this._target() : null,
    );
    if (this._failDemo() && this._algorithm() === 'dijkstra' && frames.length) {
      const check = checkDijkstra(this.preset(), this._start());
      const last = frames[frames.length - 1];
      const nodes = { ...last.state.nodes };
      check.wrong.forEach((v) => (nodes[v] = 'removed'));
      frames.push({
        state: {
          ...last.state,
          nodes,
          result: `Wrong: ${check.wrong.map((v) => `${v} should be ${check.truth.get(v)}`).join(', ') || 'none'}`,
        },
        note: describeCheck(check),
        line: -1,
        vars: Object.fromEntries(
          [...check.truth].map(([v, d]) => [
            `${v}: Dijkstra / true`,
            `${check.dijkstra.get(v)} / ${d}`,
          ]),
        ),
      });
    }
    this.player.load(frames, autoplay);
  }
}
