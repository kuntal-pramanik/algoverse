import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { SharedParams } from '../../core/services/share-link';
import { InputError } from '../../shared/input/parse';
import { Frame } from '../../shared/player/frame';
import { StepPlayer } from '../../shared/player/step-player';
import { freshSeed, seededRandom } from '../../shared/random/seeded-random';
import { Scene } from '../../ui/scene-view/scene';
import { FieldValues, defaultsOf, fieldsFrom } from '../scenario-page/scenario';
import { Exercise, PracticeScenario } from './practice';

/** Page-scoped state of a practice task. Nothing is scored or stored. */
@Injectable()
export class PracticeStore {
  /** Every solved step becomes a frame, so the finished solution can be replayed. */
  readonly player = new StepPlayer<Scene>();

  private readonly _scenario = signal<PracticeScenario | null>(null);
  private readonly _values = signal<FieldValues>({});
  private readonly _accepted = signal<FieldValues>({});
  private readonly _error = signal('');
  private readonly _feedback = signal('');
  private readonly _question = signal<string | null>(null);
  private exercise: Exercise | null = null;
  private slips = 0;
  private shown = 0;

  readonly values = this._values.asReadonly();
  readonly share = this._accepted.asReadonly();
  /** Problem with the form input. */
  readonly error = this._error.asReadonly();
  /** Reaction to a wrong answer. */
  readonly feedback = this._feedback.asReadonly();
  readonly question = this._question.asReadonly();
  readonly done = computed(() => this._scenario() !== null && this._question() === null);
  readonly view = computed<Scene>(() => this.player.current()?.state ?? { panels: [] });
  /** Only the newest step can be answered (not while looking back). */
  readonly current = computed(() => this.player.index() === this.player.total() - 1);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
  }

  load(scenario: PracticeScenario): void {
    if (scenario === this._scenario()) return;
    this._scenario.set(scenario);
    this.start(defaultsOf(scenario));
  }

  setField(id: string, value: string): void {
    this._values.update((v) => ({ ...v, [id]: value }));
  }

  restart(): void {
    this.start(this._values());
  }

  example(values: FieldValues = {}): void {
    const s = this._scenario();
    if (s) this.start({ ...defaultsOf(s), ...values });
  }

  randomize(): void {
    const s = this._scenario();
    if (s)
      this.start({ ...this._values(), ...s.random(seededRandom(freshSeed()), this._values()) });
  }

  restore(params: SharedParams): void {
    const s = this._scenario();
    if (s) this.start(fieldsFrom(s, params));
  }

  answer(given: string): boolean {
    const ex = this.exercise;
    if (!ex || ex.question() === null) return false;
    const text = given.trim();
    if (!text) return false;
    const { right, note } = ex.answer(text);
    if (!right) {
      this.slips++;
      this._feedback.set(note);
      return false;
    }
    this.advance(note);
    return true;
  }

  /** Solves the current question and explains it. */
  reveal(): void {
    const ex = this.exercise;
    if (!ex || ex.question() === null) return;
    this.shown++;
    this.advance(ex.answer(ex.solution()).note);
  }

  private advance(note: string): void {
    const ex = this.exercise!;
    this._feedback.set('');
    const question = ex.question();
    this._question.set(question);
    const frame: Frame<Scene> = {
      state: ex.view(),
      note: question === null ? `${note} ${ex.summary()} ${this.review()}` : note,
      line: -1,
    };
    this.player.loadAtEnd([...this.player.frames(), frame]);
  }

  private review(): string {
    if (!this.slips && !this.shown) return 'You solved it without a single slip.';
    const parts = [
      this.slips ? `${this.slips} wrong ${this.slips === 1 ? 'try' : 'tries'}` : '',
      this.shown ? `${this.shown} shown ${this.shown === 1 ? 'answer' : 'answers'}` : '',
    ].filter(Boolean);
    return `This time: ${parts.join(' and ')}. Replay the steps below, or try a new one.`;
  }

  private start(values: FieldValues): void {
    const s = this._scenario();
    if (!s) return;
    this._values.set(values);
    try {
      this.exercise = s.create(values);
    } catch (e) {
      if (!(e instanceof InputError)) throw e;
      this._error.set(e.message);
      return;
    }
    this._error.set('');
    this._feedback.set('');
    this._accepted.set(values);
    this.slips = this.shown = 0;
    this._question.set(this.exercise.question());
    this.player.load([
      {
        state: this.exercise.view(),
        note: 'Goal: you are the algorithm now. Solve it step by step.',
        line: -1,
      },
    ]);
  }
}
