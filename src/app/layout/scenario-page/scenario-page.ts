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
import { restoreShared } from '../../core/services/share-link';
import { freshSeed, seededRandom } from '../../shared/random/seeded-random';
import { SceneView } from '../../ui/scene-view/scene-view';
import { VisualizerTemplate } from '../visualizer-template/visualizer-template';
import { Scenario } from './scenario';
import { ScenarioFields } from './scenario-fields';
import { ScenarioStore } from './scenario-store';
import { ScenarioToolbar } from './scenario-toolbar';

/**
 * Page for topics described by a {@link Scenario} (form fields + pure engine). Routes load the
 * scenario lazily: `resolve: { scenario: () => import('./scenarios/x').then((m) => m.X) }`.
 */
@Component({
  selector: 'scenario-page',
  imports: [VisualizerTemplate, SceneView, ScenarioFields, ScenarioToolbar],
  providers: [ScenarioStore],
  templateUrl: './scenario-page.html',
  styleUrl: './scenario-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScenarioPage {
  protected readonly store = inject(ScenarioStore);

  /** Route data `scenario`. */
  readonly scenario = input.required<Scenario>();

  protected readonly hasInputs = computed(() =>
    this.scenario().fields.some((f) => f.kind === 'text' || f.kind === 'number'),
  );
  protected readonly structure = computed(() => {
    const s = this.scenario();
    return s.kind === 'structure' ? s : undefined;
  });
  /** Text in the value box of a structure. */
  protected readonly value = signal('');

  constructor() {
    effect(() => {
      const s = this.scenario();
      untracked(() => this.store.load(s));
    });
    restoreShared((p) => this.store.restore(p));
  }

  protected choose(id: string, value: string): void {
    this.store.setField(id, value);
    this.store.run();
  }

  protected operate(id: string): void {
    const needs = this.structure()?.ops.find((o) => o.id === id)?.needsValue;
    if (this.store.operate(id, this.value()) && needs) this.value.set('');
  }

  protected randomValue(): void {
    const s = this.structure();
    if (s) this.value.set(s.randomValue(seededRandom(freshSeed())));
  }
}
