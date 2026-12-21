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
import { parseNumberList } from '../../../../shared/random/seeded-random';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { CounterexampleCard } from '../../../../ui/counterexample-card/counterexample-card';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { Select, SelectOption } from '../../../../ui/select/select';
import {
  SEARCH_ALGORITHMS,
  SEARCH_LABELS,
  SearchAlgorithmId,
  SearchPreset,
} from '../../models/searching';
import { MAX_SEARCH_SIZE, MIN_SEARCH_SIZE, SearchingStore } from '../../state/searching-store';

@Component({
  selector: 'searching-page',
  imports: [VisualizerTemplate, ArrayCells, SegmentedControl, Select, CounterexampleCard],
  providers: [SearchingStore],
  templateUrl: './searching.html',
  styleUrl: './searching.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchingPage {
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  protected readonly store = inject(SearchingStore);

  /** Route param `:algo`. */
  readonly algo = input<string>('linear');
  /** Query params `?values=…&target=…` from a shared link. */
  readonly values = input<string | undefined>(undefined);
  readonly target = input<string | undefined>(undefined);

  /** Query params that recreate this run (used by "Copy link"). */
  protected readonly share = computed(() => ({
    values: this.store.input().join(','),
    target: this.store.target(),
  }));

  protected readonly minSize = MIN_SEARCH_SIZE;
  protected readonly maxSize = MAX_SEARCH_SIZE;
  protected readonly targetText = signal('');
  protected readonly listText = signal('');
  protected readonly message = signal('');
  protected readonly error = signal('');
  protected readonly options: SegmentOption<SearchAlgorithmId>[] = SEARCH_ALGORITHMS.map((id) => ({
    id,
    label: SEARCH_LABELS[id],
  }));
  protected readonly presets: SelectOption<SearchPreset>[] = [
    { value: 'random', label: 'Random (sorted)' },
    { value: 'uniform', label: 'Uniform steps' },
    { value: 'skewed', label: 'Skewed growth' },
  ];
  protected readonly legend: LegendItem[] = [
    { state: 'compare', label: 'Probing' },
    { state: 'visited', label: 'Already checked' },
    { state: 'muted', label: 'Eliminated' },
    { state: 'found', label: 'Found' },
  ];

  constructor() {
    effect(() => {
      const id = this.algo() as SearchAlgorithmId;
      if (SEARCH_ALGORITHMS.includes(id)) this.store.selectAlgorithm(id);
    });
    // a shared link carries its numbers and target in the address
    effect(() => {
      const text = this.values();
      const target = Number(this.target());
      untracked(() => {
        if (text) {
          const nums = parseNumberList(text, MAX_SEARCH_SIZE);
          if (nums.length >= 2) this.store.setCustom(nums);
        }
        if (this.target() && Number.isInteger(target)) this.store.setTarget(target);
      });
    });
  }

  /** "Watch it fail" input for the current algorithm, if any. */
  protected readonly counter = computed(() => {
    const topic = this.catalog.byRoute('searching/' + this.store.algorithm());
    return topic ? this.catalog.counterexample(topic.id) : undefined;
  });

  protected loadCounter(c: CounterexampleDto): void {
    if (!c.values) return;
    this.error.set('');
    this.message.set('');
    this.listText.set('');
    this.store.setCustom(c.values);
    if (c.target !== undefined) this.store.setTarget(c.target);
  }

  protected choose(id: SearchAlgorithmId): void {
    void this.router.navigate(['/searching', id]);
  }

  protected applyTarget(): void {
    const text = this.targetText().trim();
    if (!text) {
      this.error.set('');
      this.store.run();
      return;
    }
    if (!/^-?\d+$/.test(text)) {
      this.error.set('The target must be a whole number, e.g. 42.');
      return;
    }
    this.error.set('');
    this.store.setTarget(Number(text));
  }

  protected loadCustom(): void {
    const values = parseNumberList(this.listText(), 99);
    if (values.length > MAX_SEARCH_SIZE) {
      this.error.set(`Please enter at most ${MAX_SEARCH_SIZE} numbers.`);
      return;
    }
    const note = this.store.setCustom(values);
    const failed = note.startsWith('Enter');
    this.error.set(failed ? note : '');
    this.message.set(failed ? '' : note);
  }

  protected onPreset(preset: SearchPreset | undefined): void {
    if (preset) this.store.setPreset(preset);
  }

  protected onSize(event: Event): void {
    this.store.setSize(Number((event.target as HTMLInputElement).value));
  }
}
