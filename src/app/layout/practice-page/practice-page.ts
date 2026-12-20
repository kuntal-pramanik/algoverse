import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { restoreShared } from '../../core/services/share-link';
import { SceneView } from '../../ui/scene-view/scene-view';
import { ScenarioFields } from '../scenario-page/scenario-fields';
import { ScenarioToolbar } from '../scenario-page/scenario-toolbar';
import { VisualizerTemplate } from '../visualizer-template/visualizer-template';
import { PracticeScenario } from './practice';
import { PracticeStore } from './practice-store';

/** Page for tasks the learner solves by hand. Route data: `scenario` (a {@link PracticeScenario}). */
@Component({
  selector: 'practice-page',
  imports: [VisualizerTemplate, SceneView, ScenarioFields, ScenarioToolbar],
  providers: [PracticeStore],
  templateUrl: './practice-page.html',
  styleUrl: './practice-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PracticePage {
  protected readonly store = inject(PracticeStore);
  readonly scenario = input.required<PracticeScenario>();
  protected readonly text = signal('');

  constructor() {
    effect(() => {
      const s = this.scenario();
      untracked(() => this.store.load(s));
    });
    restoreShared((p) => this.store.restore(p));
  }

  protected choose(id: string, value: string): void {
    this.store.setField(id, value);
    this.store.restart();
  }

  protected submit(): void {
    if (this.store.answer(this.text())) this.text.set('');
  }
}
