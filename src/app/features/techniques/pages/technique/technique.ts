import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { BarChart } from '../../../../ui/bar-chart/bar-chart';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { TECHNIQUES, TechniqueId, TechniqueMode } from '../../models/techniques';
import { TechniquesStore } from '../../state/techniques-store';

const LEGENDS: Record<TechniqueMode, LegendItem[]> = {
  'pair-sum': [
    { state: 'compare', label: 'Pair being summed' },
    { state: 'muted', label: 'Ruled out' },
    { state: 'found', label: 'Answer' },
  ],
  water: [
    { state: 'active', label: 'Walls l and r' },
    { state: 'frontier', label: 'Water between them' },
    { state: 'muted', label: 'Ruled out' },
    { state: 'found', label: 'Best container' },
  ],
  fixed: [
    { state: 'active', label: 'Window' },
    { state: 'new', label: 'Entering' },
    { state: 'removed', label: 'Leaving' },
    { state: 'found', label: 'Best window' },
  ],
  'longest-unique': [
    { state: 'active', label: 'Window' },
    { state: 'new', label: 'Just added' },
    { state: 'removed', label: 'Repeated copy' },
    { state: 'found', label: 'Longest' },
  ],
  'range-sum': [
    { state: 'new', label: 'Prefix being built' },
    { state: 'found', label: 'Queried range' },
    { state: 'active', label: 'P[r + 1]' },
    { state: 'pivot', label: 'P[l]' },
  ],
  'max-subarray': [
    { state: 'compare', label: 'Current element' },
    { state: 'active', label: 'Current run' },
    { state: 'removed', label: 'Negative value' },
    { state: 'found', label: 'Best subarray' },
  ],
  'three-way': [
    { state: 'compare', label: 'a[mid]' },
    { state: 'swap', label: '0 zone' },
    { state: 'path', label: '1 zone' },
    { state: 'visited', label: '2 zone' },
  ],
  'next-greater': [
    { state: 'compare', label: 'Current element' },
    { state: 'active', label: 'Stack top' },
    { state: 'found', label: 'Answered now' },
    { state: 'removed', label: 'No greater (−1)' },
  ],
  histogram: [
    { state: 'compare', label: 'Current bar' },
    { state: 'pivot', label: 'Bar being measured' },
    { state: 'found', label: 'Its rectangle' },
    { state: 'active', label: 'Pushed' },
  ],
};

/** One page for every array-technique pattern; the route data picks the technique. */
@Component({
  selector: 'technique-page',
  imports: [VisualizerTemplate, ArrayCells, BarChart, SegmentedControl],
  providers: [TechniquesStore],
  templateUrl: './technique.html',
  styleUrl: './technique.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TechniquePage {
  protected readonly store = inject(TechniquesStore);
  /** Query params that recreate this run. */
  protected readonly share = computed(() => ({ mode: this.store.mode(), ...this.store.form() }));

  /** Route data `technique`. */
  readonly technique = input<string>('two-pointers');

  protected readonly inputText = signal('');
  protected readonly paramText = signal('');
  protected readonly extraText = signal('');

  protected readonly modeOptions = computed<SegmentOption<TechniqueMode>[]>(() =>
    this.store.modes().map((m) => ({ id: m.id, label: m.label })),
  );
  protected readonly legend = computed(() => LEGENDS[this.store.mode()]);

  constructor() {
    effect(() => {
      const id = this.technique() as TechniqueId;
      if (TECHNIQUES[id]) this.store.selectTechnique(id);
    });
    restoreShared((p) => {
      const mode = this.store.modes().find((m) => m.id === p['mode'])?.id;
      if (mode) this.store.selectMode(mode);
      const form = this.store.form();
      this.store.apply({
        input: p['input'] ?? form.input,
        param: p['param'] ?? form.param,
        extra: p['extra'] ?? form.extra,
      });
    });
    // mirror the store's form (defaults, sorted input…) into the editable fields
    effect(() => {
      const f = this.store.form();
      this.inputText.set(f.input);
      this.paramText.set(f.param);
      this.extraText.set(f.extra);
    });
  }

  protected run(): void {
    this.store.apply({ input: this.inputText(), param: this.paramText(), extra: this.extraText() });
  }
}
