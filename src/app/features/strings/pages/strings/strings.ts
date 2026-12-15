import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  computed,
} from '@angular/core';
import { Router } from '@angular/router';
import { STRING_PRESETS, StringPreset } from '../../../../data/mocks/strings';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { PatternAligner } from '../../components/pattern-aligner/pattern-aligner';
import { STRING_ALGORITHMS, STRING_LABELS, StringAlgorithmId } from '../../models/strings';
import { StringsStore } from '../../state/strings-store';

@Component({
  selector: 'strings-page',
  imports: [VisualizerTemplate, ArrayCells, SegmentedControl, PatternAligner],
  providers: [StringsStore],
  templateUrl: './strings.html',
  styleUrl: './strings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StringsPage {
  private readonly router = inject(Router);
  protected readonly store = inject(StringsStore);
  /** Query params that recreate this run. */
  protected readonly share = computed(() => ({
    text: this.store.text(),
    pattern: this.store.needsPattern() ? this.store.pattern() : '',
    q: this.store.algorithm() === 'rabin-karp' ? this.store.modulus() : '',
  }));

  /** Route param `:algo`. */
  readonly algo = input<string>('naive');

  protected readonly presets = STRING_PRESETS;
  protected readonly textDraft = signal(this.store.text());
  protected readonly patternDraft = signal(this.store.pattern());
  protected readonly modDraft = signal(String(this.store.modulus()));
  protected readonly error = signal('');

  protected readonly options: SegmentOption<StringAlgorithmId>[] = STRING_ALGORITHMS.map((id) => ({
    id,
    label: STRING_LABELS[id],
  }));
  protected readonly legend: LegendItem[] = [
    { state: 'found', label: 'Characters match' },
    { state: 'swap', label: 'Mismatch' },
    { state: 'frontier', label: 'Window / Z-box' },
    { state: 'sorted', label: 'Reported match' },
    { state: 'new', label: 'Table entry just written' },
  ];

  constructor() {
    effect(() => {
      const id = this.algo() as StringAlgorithmId;
      if (STRING_ALGORITHMS.includes(id)) {
        this.store.selectAlgorithm(id);
        this.textDraft.set(this.store.text());
      }
    });
    restoreShared((p) => {
      if (p['text'] !== undefined) this.textDraft.set(p['text']);
      if (p['pattern'] !== undefined) this.patternDraft.set(p['pattern']);
      if (p['q'] !== undefined) this.modDraft.set(p['q']);
      this.apply();
    });
  }

  protected choose(id: StringAlgorithmId): void {
    void this.router.navigate(['/strings', id]);
  }

  protected apply(): void {
    const mod = this.store.algorithm() === 'rabin-karp' ? Number(this.modDraft()) : undefined;
    const err = this.store.setInput(this.textDraft(), this.patternDraft(), mod);
    this.error.set(err ?? '');
  }

  protected usePreset(p: StringPreset): void {
    this.textDraft.set(p.text);
    this.patternDraft.set(p.pattern);
    if (p.modulus) this.modDraft.set(String(p.modulus));
    this.apply();
  }
}
