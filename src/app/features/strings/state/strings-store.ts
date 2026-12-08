import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import {
  MAX_MANACHER_TEXT,
  MAX_PATTERN,
  MAX_TEXT,
  STRING_DEFAULT,
} from '../../../data/mocks/strings';
import { StepPlayer } from '../../../shared/player/step-player';
import { NEEDS_PATTERN, StringAlgorithmId, StringState } from '../models/strings';
import { StringsEngine } from '../services/strings-engine';

/** Page-scoped state for the string-matching visualizer. */
@Injectable()
export class StringsStore {
  private readonly engine = inject(StringsEngine);
  readonly player = new StepPlayer<StringState>();

  private readonly _algorithm = signal<StringAlgorithmId>('naive');
  private readonly _text = signal<string>(STRING_DEFAULT.text);
  private readonly _pattern = signal<string>(STRING_DEFAULT.pattern);
  private readonly _modulus = signal<number>(STRING_DEFAULT.modulus);

  readonly algorithm = this._algorithm.asReadonly();
  readonly text = this._text.asReadonly();
  readonly pattern = this._pattern.asReadonly();
  readonly modulus = this._modulus.asReadonly();
  readonly info = computed(() => this.engine.info(this._algorithm()));
  readonly needsPattern = computed(() => NEEDS_PATTERN(this._algorithm()));

  readonly view = computed<StringState>(
    () =>
      this.player.current()?.state ?? {
        mode: 'align',
        text: [...this._text()].map((value, i) => ({ id: `t${i}`, value })),
        textLabel: 'Text T',
        pattern: [...this._pattern()].map((value, j) => ({ id: `p${j}`, value })),
        shift: 0,
        pointers: [],
        matches: [],
        comparisons: 0,
        chips: [],
      },
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.player.dispose());
    this.rebuild();
  }

  selectAlgorithm(id: StringAlgorithmId): void {
    if (id === this._algorithm()) return;
    this._algorithm.set(id);
    if (id === 'manacher' && this._text().length > MAX_MANACHER_TEXT)
      this._text.set('BABCBABCBACCBA');
    this.rebuild();
  }

  /**
   * Validates and applies the learner's text / pattern (and optional modulus).
   * Returns an error message, or null on success.
   */
  setInput(text: string, pattern: string, modulus?: number): string | null {
    const T = text.trim();
    const P = pattern.trim();
    const algo = this._algorithm();
    const maxText = algo === 'manacher' ? MAX_MANACHER_TEXT : MAX_TEXT;
    if (!T) return 'Please type some text.';
    if (/\s/.test(T) || /\s/.test(P))
      return 'Spaces are hard to see in the cells – please leave them out.';
    if (T.includes('$') || T.includes('#') || P.includes('$') || P.includes('#'))
      return "'$' and '#' are used as separators by the Z and Manacher algorithms – please pick other characters.";
    if (T.length > maxText)
      return `Keep the text to ${maxText} characters or fewer so every step stays readable.`;
    if (NEEDS_PATTERN(algo)) {
      if (!P) return 'Please type a pattern to search for.';
      if (P.length > MAX_PATTERN) return `Keep the pattern to ${MAX_PATTERN} characters or fewer.`;
      if (P.length > T.length) return 'The pattern must not be longer than the text.';
    }
    if (modulus !== undefined) {
      if (!Number.isInteger(modulus) || modulus < 2 || modulus > 100_000)
        return 'The modulus q must be a whole number between 2 and 100000 (a prime works best).';
      this._modulus.set(modulus);
    }
    this._text.set(T);
    if (P) this._pattern.set(P);
    this.rebuild();
    return null;
  }

  private rebuild(): void {
    this.player.load(
      this.engine.generate(this._algorithm(), this._text(), this._pattern(), this._modulus()),
    );
  }
}
