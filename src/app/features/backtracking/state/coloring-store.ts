import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { COLORING_GRAPHS, PUZZLE_DEFAULTS } from '../../../data/mocks/backtracking';
import { StepPlayer } from '../../../shared/player/step-player';
import { ColoringState, PuzzleGraph } from '../models/backtracking';
import { PuzzleEngine, parseColoringGraph } from '../services/puzzle-engine';

export type ColoringPresetId = keyof typeof COLORING_GRAPHS | 'custom';

/** Page-scoped state for graph colouring. */
@Injectable()
export class ColoringStore {
  private readonly engine = inject(PuzzleEngine);
  readonly player = new StepPlayer<ColoringState>();
  private readonly _graph = signal<PuzzleGraph>(COLORING_GRAPHS.map);
  private readonly _preset = signal<ColoringPresetId>('map');
  private readonly _m = signal<number>(PUZZLE_DEFAULTS.colors);
  readonly preset = this._preset.asReadonly();
  readonly m = this._m.asReadonly();
  readonly graph = this._graph.asReadonly();
  readonly view = computed<ColoringState | undefined>(() => this.player.current()?.state);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  setPreset(id: Exclude<ColoringPresetId, 'custom'>): void {
    this._preset.set(id);
    this._graph.set(COLORING_GRAPHS[id]);
    this.rebuild(true);
  }

  /** Returns an error message, or null when applied. */
  setColors(raw: number | string): string | null {
    const m = Number(raw);
    if (!Number.isInteger(m) || m < 1 || m > 4)
      return 'Number of colours must be 1, 2, 3 or 4 (the four-colour theorem says 4 is always enough for a map).';
    this._m.set(m);
    this.rebuild(true);
    return null;
  }

  /** Returns an error message, or null when applied. */
  setCustom(text: string): string | null {
    const { graph, error } = parseColoringGraph(text);
    if (!graph) return error ?? 'Invalid graph.';
    this._preset.set('custom');
    this._graph.set(graph);
    this.rebuild(true);
    return null;
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.graphColoring(this._graph(), this._m()), autoplay);
  }
}
