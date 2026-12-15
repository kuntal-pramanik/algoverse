import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { MAX_SHARED_OPS, SharedParams } from '../../core/services/share-link';
import { InputError } from '../../shared/input/parse';
import { StepPlayer } from '../../shared/player/step-player';
import { freshSeed, seededRandom } from '../../shared/random/seeded-random';
import { Scene } from '../../ui/scene-view/scene';
import { FieldValues, Machine, Scenario, defaultsOf } from './scenario';

type Op = readonly [id: string, value: string];

const EMPTY: Scene = { panels: [] };
/** Marks a shared structure that was emptied on purpose (instead of the opening example). */
const CLEARED = 'clear';

/** Page-scoped state for every scenario-driven topic. */
@Injectable()
export class ScenarioStore {
  readonly player = new StepPlayer<Scene>();

  private readonly _scenario = signal<Scenario | null>(null);
  /** Text in the form (may be invalid while the learner types). */
  private readonly _values = signal<FieldValues>({});
  /** Values of the run on screen. */
  private readonly _accepted = signal<FieldValues>({});
  private readonly _error = signal('');
  private readonly _log = signal<readonly Op[]>([]);
  private readonly _op = signal('');
  private readonly machine = signal<Machine | null>(null);

  readonly scenario = this._scenario.asReadonly();
  readonly values = this._values.asReadonly();
  readonly error = this._error.asReadonly();
  readonly log = this._log.asReadonly();

  readonly view = computed<Scene>(
    () => this.player.current()?.state ?? this.machine()?.view() ?? EMPTY,
  );

  readonly code = computed<readonly string[]>(() => {
    const s = this._scenario();
    if (!s) return [];
    return s.kind === 'algorithm' ? s.code(this._accepted()) : (s.code[this._op()] ?? []);
  });

  /** Query parameters that recreate this run. */
  readonly share = computed<Record<string, string>>(() => {
    if (this._scenario()?.kind !== 'structure') return this._accepted();
    const ops = this._log().map(([id, v]) => (v ? `${id}:${encodeURIComponent(v)}` : id));
    return { ...this._accepted(), ops: ops.join(';') || CLEARED };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
  }

  load(scenario: Scenario): void {
    if (scenario === this._scenario()) return;
    this._scenario.set(scenario);
    this.example();
  }

  /** Loads the opening example, or one of the scenario's extra examples. */
  example(values: FieldValues = {}): void {
    const s = this._scenario();
    if (s) this.apply({ ...defaultsOf(s), ...values }, s.kind === 'structure' ? s.initial : []);
  }

  setField(id: string, value: string): void {
    this._values.update((v) => ({ ...v, [id]: value }));
  }

  /** Runs the algorithm on the form, or replays the operations with the form's settings. */
  run(): boolean {
    return this.apply(this._values(), this._log());
  }

  randomize(): void {
    const s = this._scenario();
    if (s?.kind !== 'algorithm') return;
    this.apply({ ...this._values(), ...s.random(seededRandom(freshSeed()), this._values()) }, []);
  }

  /** Runs one operation of a structure; on bad input the structure stays as it is. */
  operate(id: string, value: string): boolean {
    const s = this._scenario();
    const m = this.machine();
    if (s?.kind !== 'structure' || !m) return false;
    const op = s.ops.find((o) => o.id === id);
    if (!op) return false;
    const arg = op.needsValue ? value.trim() : '';
    const frames = this.attempt(() => {
      if (op.needsValue && !arg) throw new InputError(`Enter a value first (${s.valueLabel}).`);
      return m.op(id, arg);
    });
    if (!frames) return false;
    this._op.set(id);
    const reads = new Set(s.ops.filter((o) => o.read).map((o) => o.id));
    this._log.update((log) => [...log.filter((o) => !reads.has(o[0])), [id, arg]]);
    this.player.load(frames, true);
    return true;
  }

  /** Empties a structure. */
  clear(): void {
    this.apply(this._accepted(), []);
  }

  /** Applies the parameters of a shared link; whatever is unknown is ignored. */
  restore(params: SharedParams): void {
    const s = this._scenario();
    if (!s) return;
    const values: Record<string, string> = { ...defaultsOf(s) };
    for (const f of s.fields) {
      const v = params[f.id];
      if (v !== undefined && (f.kind !== 'choice' || f.options?.some((o) => o.id === v)))
        values[f.id] = v;
    }
    let ops: readonly Op[] = s.kind === 'structure' ? s.initial : [];
    if (params['ops'] && s.kind === 'structure')
      ops = params['ops']
        .split(';')
        .slice(0, MAX_SHARED_OPS)
        .map((t): Op => {
          const at = t.indexOf(':');
          return at < 0 ? [t, ''] : [t.slice(0, at), decode(t.slice(at + 1))];
        });
    this.apply(values, ops);
  }

  private apply(values: FieldValues, ops: readonly Op[]): boolean {
    const s = this._scenario();
    if (!s) return false;
    this._values.set(values);
    if (s.kind === 'algorithm') {
      const frames = this.attempt(() => s.run(values));
      if (!frames) return false;
      this._accepted.set(values);
      this.player.load(frames, true);
      return true;
    }
    const m = this.attempt(() => s.create(values));
    if (!m) return false;
    this._accepted.set(values);
    this.machine.set(m);
    this._log.set([]);
    this._op.set(s.ops[0].id);
    this.player.load([]);
    for (const [id, value] of ops) this.operate(id, value);
    return true;
  }

  private attempt<T>(work: () => T): T | null {
    try {
      const out = work();
      this._error.set('');
      return out;
    } catch (e) {
      if (!(e instanceof InputError)) throw e;
      this._error.set(e.message);
      return null;
    }
  }
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
