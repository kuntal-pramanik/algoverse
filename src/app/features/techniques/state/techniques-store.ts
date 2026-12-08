import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepPlayer } from '../../../shared/player/step-player';
import {
  freshSeed,
  parseNumberList,
  randomInt,
  seededRandom,
} from '../../../shared/random/seeded-random';
import {
  ModeConfig,
  TECHNIQUES,
  TechInput,
  TechState,
  TechniqueId,
  TechniqueMode,
} from '../models/techniques';
import { TechniquesEngine } from '../services/techniques-engine';

export interface TechFormValue {
  readonly input: string;
  readonly param: string;
  readonly extra: string;
}

/** Page-scoped state for the array-technique visualizers. */
@Injectable()
export class TechniquesStore {
  private readonly engine = inject(TechniquesEngine);
  readonly player = new StepPlayer<TechState>();

  private readonly _technique = signal<TechniqueId>('two-pointers');
  private readonly _mode = signal<TechniqueMode>('pair-sum');
  private readonly _form = signal<TechFormValue>(
    this.defaults(TECHNIQUES['two-pointers'].modes[0]),
  );
  private readonly _error = signal('');
  private readonly _notice = signal('');

  readonly technique = this._technique.asReadonly();
  readonly mode = this._mode.asReadonly();
  readonly form = this._form.asReadonly();
  readonly error = this._error.asReadonly();
  readonly notice = this._notice.asReadonly();

  readonly modes = computed(() => TECHNIQUES[this._technique()].modes);
  readonly config = computed<ModeConfig>(
    () => this.modes().find((m) => m.id === this._mode()) ?? this.modes()[0],
  );
  readonly info = computed(() => this.engine.info(this._mode()));
  readonly view = computed<TechState>(
    () => this.player.current()?.state ?? { rows: [], chips: [] },
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.apply(this._form(), false); // the page template auto-plays on load
  }

  selectTechnique(id: TechniqueId): void {
    if (!TECHNIQUES[id] || id === this._technique()) return;
    this._technique.set(id);
    this.selectMode(TECHNIQUES[id].modes[0].id, true);
  }

  selectMode(mode: TechniqueMode, force = false): void {
    if (mode === this._mode() && !force) return;
    const cfg = this.modes().find((m) => m.id === mode);
    if (!cfg) return;
    this._mode.set(mode);
    this.apply(this.defaults(cfg));
  }

  resetDefaults(): void {
    this.apply(this.defaults(this.config()));
  }

  /** Fills the form with a fresh random input that suits the current mode. */
  randomize(): void {
    const cfg = this.config();
    const rand = seededRandom(freshSeed());
    const n = randomInt(rand, Math.min(6, cfg.maxLength), Math.min(10, cfg.maxLength));
    let input: string;
    if (cfg.input === 'text') {
      const letters = 'abcdefg';
      input = Array.from(
        { length: n + 2 },
        () => letters[randomInt(rand, 0, letters.length - 1)],
      ).join('');
    } else {
      const [lo, hi] =
        cfg.id === 'max-subarray'
          ? [-9, 9]
          : cfg.range[0] < 0
            ? [1, 30]
            : [cfg.range[0], Math.min(cfg.range[1], 12)];
      let values = Array.from({ length: n }, () => randomInt(rand, lo, hi));
      if (cfg.sorted) values = [...new Set(values)].sort((a, b) => a - b);
      input = values.join(', ');
    }
    let param = this._form().param;
    if (cfg.id === 'pair-sum') {
      const v = parseNumberList(input);
      param = String(v.length > 2 ? v[1] + v[v.length - 2] : cfg.param!.default);
    }
    let extra = this._form().extra;
    if (cfg.extra) {
      const a = randomInt(rand, 0, Math.floor(n / 2));
      extra = `${a}-${Math.min(n - 1, a + 2)}, 0-${n - 1}`;
    }
    this.apply({ input, param, extra });
  }

  /** Validates the learner's input; on success regenerates frames and plays them. */
  apply(form: TechFormValue, autoplay = true): boolean {
    this._form.set(form);
    const cfg = this.config();
    const parsed = this.parse(cfg, form);
    if (typeof parsed === 'string') {
      this._error.set(parsed);
      return false;
    }
    this._error.set('');
    this.player.load(this.engine.generate(cfg.id, parsed.input), autoplay);
    this._notice.set(parsed.notice);
    if (parsed.notice) this._form.update((f) => ({ ...f, input: parsed.input.numbers.join(', ') }));
    return true;
  }

  private defaults(cfg: ModeConfig): TechFormValue {
    return {
      input: cfg.defaultInput,
      param: cfg.param ? String(cfg.param.default) : '',
      extra: cfg.extra?.default ?? '',
    };
  }

  private parse(
    cfg: ModeConfig,
    form: TechFormValue,
  ): { input: TechInput; notice: string } | string {
    let notice = '';
    let numbers: number[] = [];
    let text = '';
    if (cfg.input === 'text') {
      text = form.input.trim();
      if (!text) return 'Type some text first, e.g. "abcabcbb".';
      if (text.length > cfg.maxLength)
        return `Please keep the text to at most ${cfg.maxLength} characters.`;
    } else {
      const raw = form.input.trim();
      if (!raw) return `Enter some numbers, e.g. ${cfg.placeholder}.`;
      const tokens = raw.split(/[\s,;]+/).filter(Boolean);
      const bad = tokens.find((t) => !/^-?\d+$/.test(t));
      if (bad) return `"${bad}" is not a whole number. Use numbers separated by commas.`;
      numbers = parseNumberList(raw, 999);
      const min = cfg.id === 'max-subarray' ? 1 : 2;
      if (numbers.length < min) return `Enter at least ${min} numbers.`;
      if (numbers.length > cfg.maxLength)
        return `Please enter at most ${cfg.maxLength} numbers so the animation stays readable.`;
      const [lo, hi] = cfg.range;
      const out = numbers.find((v) => v < lo || v > hi);
      if (out !== undefined) {
        return cfg.id === 'three-way'
          ? `Only 0, 1 and 2 are allowed here (found ${out}).`
          : `Keep values between ${lo} and ${hi} (found ${out}).`;
      }
      if (cfg.sorted) {
        const sorted = [...numbers].sort((a, b) => a - b);
        if (sorted.some((v, i) => v !== numbers[i])) {
          numbers = sorted;
          notice = 'Sorted your numbers – the two-pointer trick relies on sorted input.';
        }
      }
    }
    let param = 0;
    if (cfg.param) {
      const p = form.param.trim();
      if (!/^-?\d+$/.test(p)) return `${cfg.param.label} must be a whole number.`;
      param = Number(p);
      const max = cfg.id === 'fixed' ? Math.min(cfg.param.max, numbers.length) : cfg.param.max;
      if (param < cfg.param.min || param > max)
        return `${cfg.param.label} must be between ${cfg.param.min} and ${max}.`;
    }
    const queries: [number, number][] = [];
    if (cfg.extra) {
      const parts = form.extra
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!parts.length) return 'Add at least one query like 1-3.';
      if (parts.length > 6) return 'Please use at most 6 queries.';
      for (const part of parts) {
        const m = /^(\d+)\s*(?:-|\.\.|to)\s*(\d+)$/.exec(part);
        if (!m) return `"${part}" is not a range. Write queries as l-r, e.g. 1-3.`;
        const l = Number(m[1]);
        const r = Number(m[2]);
        if (l > r) return `In "${part}" the left index must not exceed the right one.`;
        if (r >= numbers.length) return `"${part}" goes past the last index ${numbers.length - 1}.`;
        queries.push([l, r]);
      }
    }
    return { input: { numbers, text, param, queries }, notice };
  }
}
