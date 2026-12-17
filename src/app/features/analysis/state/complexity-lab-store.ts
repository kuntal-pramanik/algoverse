import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import { freshSeed } from '../../../shared/random/seeded-random';
import {
  LabAlgorithmId,
  LabFamily,
  LabMetric,
  LabScale,
  LabShape,
  LabState,
  MAX_LAB_N,
  MAX_LAB_SIZES,
  MIN_LAB_N,
  SEARCH_LAB_IDS,
  SEARCH_SHAPES,
  SORT_LAB_IDS,
  SORT_SHAPES,
} from '../models/complexity-lab';
import { ComplexityEngine } from '../services/complexity-engine';

const DEFAULT_PICK: Readonly<Record<LabFamily, readonly LabAlgorithmId[]>> = {
  sorting: ['bubble', 'insertion', 'merge', 'quick'],
  searching: ['linear', 'jump', 'binary'],
};
const DEFAULT_SHAPE: Readonly<Record<LabFamily, LabShape>> = {
  sorting: 'random',
  searching: 'miss',
};

/** Page-scoped state for the complexity lab. */
@Injectable()
export class ComplexityLabStore {
  private readonly engine = inject(ComplexityEngine);
  readonly player = new StepPlayer<LabState>();

  private readonly _family = signal<LabFamily>('sorting');
  private readonly _algorithms = signal<readonly LabAlgorithmId[]>(DEFAULT_PICK.sorting);
  private readonly _shape = signal<LabShape>('random');
  private readonly _maxN = signal(1024);
  private readonly _customSizes = signal<readonly number[] | null>(null);
  private readonly _metric = signal<LabMetric>('comparisons');
  private readonly _scale = signal<LabScale>('linear');
  private readonly _seed = signal(42);

  readonly family = this._family.asReadonly();
  readonly algorithms = this._algorithms.asReadonly();
  readonly shape = this._shape.asReadonly();
  readonly maxN = this._maxN.asReadonly();
  readonly customSizes = this._customSizes.asReadonly();
  readonly metric = this._metric.asReadonly();
  readonly scale = this._scale.asReadonly();
  readonly info = this.engine.info;

  readonly available = computed<readonly LabAlgorithmId[]>(() =>
    this._family() === 'sorting' ? SORT_LAB_IDS : SEARCH_LAB_IDS,
  );
  readonly shapes = computed<readonly LabShape[]>(() =>
    this._family() === 'sorting' ? SORT_SHAPES : SEARCH_SHAPES,
  );
  readonly sizes = computed<readonly number[]>(
    () => this._customSizes() ?? this.engine.sizesUpTo(this._maxN()),
  );

  /** Query parameters that recreate the experiment. */
  readonly share = computed(() => ({
    family: this._family(),
    algorithms: this._algorithms().join(','),
    shape: this._shape(),
    metric: this._metric(),
    scale: this._scale(),
    max: this._customSizes() ? '' : this._maxN(),
    sizes: this._customSizes()?.join(',') ?? '',
    seed: this._seed(),
  }));

  readonly view = computed<LabState>(
    () =>
      this.player.current()?.state ?? {
        sizes: this.sizes(),
        series: [],
        metric: this._metric(),
      },
  );

  /** Largest count of the whole run – keeps the chart's y axis steady while points appear. */
  readonly yMax = computed(() => {
    const last = this.player.frames().at(-1)?.state;
    return Math.max(1, ...(last?.series.flatMap((s) => s.points.map((p) => p.ops)) ?? []));
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild();
  }

  /** Applies the parameters of a shared link; returns an error message, or ''. */
  restore(p: Readonly<Record<string, string | undefined>>): string {
    if (p['family'] === 'sorting' || p['family'] === 'searching') this.setFamily(p['family']);
    const picked = (p['algorithms'] ?? '').split(',');
    const algorithms = this.available().filter((a) => picked.includes(a));
    if (algorithms.length) this._algorithms.set(algorithms);
    const seed = Number(p['seed'] ?? NaN);
    if (Number.isInteger(seed)) this._seed.set(seed);
    if (p['shape']) this.setShape(p['shape'] as LabShape);
    const metric = (['comparisons', 'writes', 'total'] as const).find((m) => m === p['metric']);
    if (metric) this.setMetric(metric);
    if (p['scale'] === 'linear' || p['scale'] === 'log') this.setScale(p['scale']);
    if (p['sizes']) return this.setCustomSizes(p['sizes']);
    const max = Number(p['max'] ?? NaN);
    if (Number.isFinite(max)) this.setMaxN(max);
    else this.rebuild();
    return '';
  }

  setFamily(family: LabFamily): void {
    if (family === this._family()) return;
    this._family.set(family);
    this._algorithms.set(DEFAULT_PICK[family]);
    this._shape.set(DEFAULT_SHAPE[family]);
    if (family === 'searching') this._metric.set('comparisons');
    this.rebuild();
  }

  /** Adds or removes an algorithm; at least one always stays selected. */
  toggleAlgorithm(id: LabAlgorithmId): void {
    if (!this.available().includes(id)) return;
    const current = this._algorithms();
    if (current.includes(id)) {
      if (current.length === 1) return;
      this._algorithms.set(current.filter((a) => a !== id));
    } else {
      this._algorithms.set(this.available().filter((a) => a === id || current.includes(a)));
    }
    this.rebuild();
  }

  setShape(shape: LabShape): void {
    if (!this.shapes().includes(shape)) return;
    this._shape.set(shape);
    this.rebuild();
  }

  setMaxN(max: number): void {
    this._maxN.set(Math.min(MAX_LAB_N, Math.max(32, Math.round(max))));
    this._customSizes.set(null);
    this.rebuild();
  }

  setMetric(metric: LabMetric): void {
    if (this._family() === 'searching' && metric !== 'comparisons') return;
    this._metric.set(metric);
    this.rebuild();
  }

  /** Only changes how the chart is drawn – the measurements stay the same. */
  setScale(scale: LabScale): void {
    this._scale.set(scale);
  }

  /** Measures again on freshly generated random data. */
  reshuffle(): void {
    this._seed.set(freshSeed());
    this.rebuild();
  }

  /**
   * Uses the learner's own input sizes ("100, 200, 400, 800").
   * Returns an error message, or '' when the sizes were accepted.
   */
  setCustomSizes(text: string): string {
    const tokens = text.split(/[\s,;]+/).filter(Boolean);
    if (!tokens.length) return 'Enter at least three sizes, e.g. 100, 200, 400, 800.';
    const bad = tokens.find((t) => !/^\d+$/.test(t));
    if (bad) return `"${bad}" is not a whole number – sizes are counts of items, like 250.`;
    const sizes = [...new Set(tokens.map(Number))].sort((a, b) => a - b);
    if (sizes.some((n) => n < MIN_LAB_N || n > MAX_LAB_N))
      return `Keep every size between ${MIN_LAB_N} and ${MAX_LAB_N.toLocaleString('en-US')}.`;
    if (sizes.length < 3)
      return 'Enter at least three different sizes so the growth can be fitted.';
    if (sizes.length > MAX_LAB_SIZES) return `Use at most ${MAX_LAB_SIZES} sizes.`;
    this._customSizes.set(sizes);
    this.rebuild();
    return '';
  }

  private rebuild(): void {
    this.player.load(
      this.engine.run({
        family: this._family(),
        algorithms: this._algorithms(),
        shape: this._shape(),
        sizes: this.sizes(),
        metric: this._metric(),
        seed: this._seed(),
      }),
    );
  }
}
