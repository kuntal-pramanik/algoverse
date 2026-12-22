import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { LAB_TIMEOUT_MS } from '../../core/services/code-runner';
import { restoreShared } from '../../core/services/share-link';
import { CodeEditor } from '../../ui/code-editor/code-editor';
import { SceneView } from '../../ui/scene-view/scene-view';
import { Select, SelectOption } from '../../ui/select/select';
import { ScenarioFields } from '../scenario-page/scenario-fields';
import { ScenarioToolbar } from '../scenario-page/scenario-toolbar';
import { VisualizerTemplate } from '../visualizer-template/visualizer-template';
import { CodeSandboxStore, MAX_CODE } from './code-sandbox-store';
import { SandboxScenario } from './sandbox';

/** "Write it yourself" page. Route data: `scenario` (a {@link SandboxScenario}). */
@Component({
  selector: 'sandbox-page',
  imports: [VisualizerTemplate, SceneView, CodeEditor, Select, ScenarioFields, ScenarioToolbar],
  providers: [CodeSandboxStore],
  templateUrl: './sandbox-page.html',
  styleUrl: './sandbox-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandboxPage {
  protected readonly store = inject(CodeSandboxStore);
  readonly scenario = input.required<SandboxScenario>();

  protected readonly maxCode = MAX_CODE;
  protected readonly seconds = LAB_TIMEOUT_MS / 1000;
  protected readonly starters = computed<SelectOption[]>(() =>
    this.scenario().starters.map((s) => ({ value: s.id, label: s.label })),
  );

  constructor() {
    effect(() => {
      const s = this.scenario();
      untracked(() => this.store.load(s));
    });
    restoreShared((p) => this.store.restore(p));
    // the worker only exists in the browser
    afterNextRender(() => void this.store.run());
  }

  protected onStarter(id: string | undefined): void {
    if (id) void this.store.useStarter(id);
  }
}
