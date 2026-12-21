import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { POINT_PRESETS } from '../../../data/mocks/geometry';
import { StepPlayer } from '../../../shared/player/step-player';
import { freshSeed, randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { GeoAlgorithm, GeoState, MAX_POINTS, Point } from '../models/geometry';
import { GeometryEngine } from '../services/geometry-engine';

const toPoints = (pairs: readonly (readonly [number, number])[]): Point[] =>
  pairs.map(([x, y], i) => ({ id: `P${i + 1}`, x, y }));

/** Page-scoped state shared by the convex hull and closest pair pages. */
@Injectable()
export class GeometryStore {
  private readonly engine = inject(GeometryEngine);

  readonly player = new StepPlayer<GeoState>();
  readonly presets = POINT_PRESETS;

  private readonly _algorithm = signal<GeoAlgorithm>('graham');
  private readonly _points = signal<readonly Point[]>(toPoints(POINT_PRESETS[0].points));
  private readonly _presetId = signal<string | null>(POINT_PRESETS[0].id);
  private readonly _error = signal('');
  private readonly _note = signal('');

  readonly algorithm = this._algorithm.asReadonly();
  readonly points = this._points.asReadonly();
  readonly presetId = this._presetId.asReadonly();
  readonly error = this._error.asReadonly();
  readonly note = this._note.asReadonly();

  readonly info = computed(() => this.engine.info(this._algorithm()));
  readonly minPoints = computed(() => (this._algorithm() === 'closest' ? 2 : 3));
  readonly pointsText = computed(() => this.engine.format(this._points()));
  /** Points as a compact query parameter (empty until there are enough to run). */
  readonly shareText = computed(() =>
    this._points().length < this.minPoints()
      ? ''
      : this._points()
          .map((p) => `${p.x},${p.y}`)
          .join(' '),
  );
  readonly view = computed<GeoState>(
    () =>
      this.player.current()?.state ?? {
        points: {},
        labels: {},
        segments: [],
        list: { label: '', items: [] },
      },
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild(false);
  }

  /** Called by each page; keeps the current points when switching hull modes. */
  setAlgorithm(id: GeoAlgorithm): void {
    if (id === this._algorithm()) return;
    this._algorithm.set(id);
    if (id === 'closest' && this._presetId() === POINT_PRESETS[0].id)
      this.loadPreset('clusters', false);
    this.rebuild(true);
  }

  usePreset(id: string): void {
    this.loadPreset(id, true);
  }

  /** Adds a point where the user clicked (no autoplay – the user decides when to run). */
  addPoint(x: number, y: number): void {
    const pts = this._points();
    if (pts.length >= MAX_POINTS) {
      this._error.set(`The plane holds at most ${MAX_POINTS} points – clear some first.`);
      return;
    }
    if (pts.some((p) => p.x === x && p.y === y)) {
      this._error.set(`There is already a point at (${x}, ${y}).`);
      return;
    }
    this._error.set('');
    this._note.set(`Added (${x}, ${y}). Press play to run on ${pts.length + 1} points.`);
    this._presetId.set(null);
    this._points.set([...pts, { id: `P${pts.length + 1}`, x, y }]);
    this.rebuild(false);
  }

  applyText(text: string): boolean {
    const parsed = this.engine.parse(text, this.minPoints());
    if (!parsed.ok) {
      this._error.set(parsed.error);
      return false;
    }
    this._error.set('');
    this._note.set(parsed.note ?? '');
    this._presetId.set(null);
    this._points.set(parsed.points);
    this.rebuild(true);
    return true;
  }

  random(count = 14): void {
    const rand = seededRandom(freshSeed());
    const seen = new Set<string>();
    const pts: Point[] = [];
    while (pts.length < count) {
      const x = randomInt(rand, 5, 95);
      const y = randomInt(rand, 5, 95);
      if (seen.has(`${x},${y}`)) continue;
      seen.add(`${x},${y}`);
      pts.push({ id: `P${pts.length + 1}`, x, y });
    }
    this._error.set('');
    this._note.set('');
    this._presetId.set(null);
    this._points.set(pts);
    this.rebuild(true);
  }

  clear(): void {
    this._points.set([]);
    this._presetId.set(null);
    this._error.set('');
    this._note.set(`Plane cleared – click to place at least ${this.minPoints()} points.`);
    this.rebuild(false);
  }

  run(): void {
    if (this._points().length < this.minPoints()) {
      this._error.set(`Place at least ${this.minPoints()} points first.`);
      return;
    }
    this._error.set('');
    this.rebuild(true);
  }

  private loadPreset(id: string, autoplay: boolean): void {
    const p = POINT_PRESETS.find((x) => x.id === id);
    if (!p) return;
    this._presetId.set(id);
    this._points.set(toPoints(p.points));
    this._error.set('');
    this._note.set('');
    if (autoplay) this.rebuild(true);
  }

  private rebuild(autoplay: boolean): void {
    this.player.load(this.engine.generate(this._algorithm(), this._points()), autoplay);
  }
}
