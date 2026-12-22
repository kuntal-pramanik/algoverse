import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { CodeRunner } from '../../core/services/code-runner';
import { SharedParams } from '../../core/services/share-link';
import { InputError } from '../../shared/input/parse';
import { StepPlayer } from '../../shared/player/step-player';
import { freshSeed, seededRandom } from '../../shared/random/seeded-random';
import { Scene } from '../../ui/scene-view/scene';
import { FieldValues, defaultsOf, fieldsFrom } from '../scenario-page/scenario';
import { SandboxScenario } from './sandbox';

export const MAX_CODE = 4000;

/** Page-scoped state of a "write it yourself" page. */
@Injectable()
export class CodeSandboxStore {
  private readonly runner = inject(CodeRunner);
  readonly player = new StepPlayer<Scene>();

  private readonly _scenario = signal<SandboxScenario | null>(null);
  private readonly _values = signal<FieldValues>({});
  private readonly _accepted = signal<FieldValues>({});
  private readonly _code = signal('');
  private readonly _error = signal('');
  private readonly _running = signal(false);
  private runId = 0;

  readonly values = this._values.asReadonly();
  readonly code = this._code.asReadonly();
  readonly error = this._error.asReadonly();
  readonly running = this._running.asReadonly();
  readonly view = computed<Scene>(() => this.player.current()?.state ?? { panels: [] });
  readonly share = computed(() => ({ ...this._accepted(), code: this._code() }));
  /** Starter whose code is in the editor, unchanged. */
  readonly starter = computed(
    () => this._scenario()?.starters.find((s) => s.code === this._code())?.id,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.runId++;
      this.player.dispose();
    });
  }

  load(scenario: SandboxScenario): void {
    if (scenario === this._scenario()) return;
    this._scenario.set(scenario);
    this._values.set(defaultsOf(scenario));
    this._code.set(scenario.starters[0].code);
  }

  setCode(code: string): void {
    this._code.set(code.slice(0, MAX_CODE));
  }

  setField(id: string, value: string): void {
    this._values.update((v) => ({ ...v, [id]: value }));
  }

  /** Changes a switch above the canvas; untouched starter code follows to the new task. */
  choose(id: string, value: string): Promise<void> {
    const untouched = this.starter() !== undefined;
    this.setField(id, value);
    if (untouched) {
      const match = this._scenario()?.starters.find((s) => s.values?.[id] === value);
      if (match) this._code.set(match.code);
    }
    return this.run();
  }

  useStarter(id: string): Promise<void> {
    const s = this._scenario()?.starters.find((x) => x.id === id);
    if (!s) return Promise.resolve();
    this._code.set(s.code);
    this._values.update((v) => ({ ...v, ...s.values }));
    return this.run();
  }

  randomize(): Promise<void> {
    const s = this._scenario();
    if (s) this._values.update((v) => ({ ...v, ...s.random(seededRandom(freshSeed()), v) }));
    return this.run();
  }

  restore(params: SharedParams): void {
    const s = this._scenario();
    if (!s) return;
    this._values.set(fieldsFrom(s, params));
    if (params['code']) this.setCode(params['code']);
  }

  /** Runs the code in the isolated worker and animates its calls; the newest run wins. */
  async run(): Promise<void> {
    const s = this._scenario();
    if (!s) return;
    const id = ++this.runId;
    const values = this._values();
    try {
      const input = s.prepare(values);
      this._running.set(true);
      const result = await this.runner.run(this._code(), input);
      if (id !== this.runId) return;
      this._accepted.set(values);
      this._error.set(result.error ?? '');
      this.player.load(s.frames(values, result), true);
    } catch (e) {
      if (!(e instanceof InputError)) throw e;
      this._error.set(e.message);
    } finally {
      if (id === this.runId) this._running.set(false);
    }
  }
}
