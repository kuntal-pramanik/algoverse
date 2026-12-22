import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** Words for the symbols the step notes use, so a voice reads them instead of skipping them. */
const SPOKEN: readonly [RegExp, string][] = [
  [/→|⇒/g, ' gives '],
  [/←/g, ' from '],
  [/≤/g, ' at most '],
  [/≥/g, ' at least '],
  [/≠/g, ' is not '],
  [/∞/g, ' infinity '],
  [/×/g, ' times '],
  [/·/g, ', '],
  [/[⌊⌋⌈⌉]/g, ''],
  [/√/g, ' square root of '],
  [/²/g, ' squared'],
  [/ⁿ/g, ' to the n'],
  [/\s+/g, ' '],
];

/** A step note as plain words for speech. */
export function spokenText(note: string): string {
  return SPOKEN.reduce((t, [re, word]) => t.replace(re, word), note).trim();
}

/**
 * Narration: reads step notes aloud with the browser's own speech synthesis (no audio is
 * downloaded and nothing leaves the browser). Session only, like sound mode.
 */
@Injectable({ providedIn: 'root' })
export class SpeechService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly _enabled = signal(false);
  private readonly _speaking = signal(false);
  readonly enabled = this._enabled.asReadonly();
  /** A note is being read right now. */
  readonly speaking = this._speaking.asReadonly();
  /** Counts utterances so a cancelled one cannot clear the state of the next. */
  private serial = 0;

  get supported(): boolean {
    return this.browser && !!this.synth() && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  setEnabled(on: boolean): void {
    this._enabled.set(on && this.supported);
    if (!on) this.stop();
  }

  /** Reads `note` aloud, cutting off whatever was being read. `rate` follows the playback speed. */
  say(note: string, rate = 1): void {
    const synth = this.synth();
    if (!this._enabled() || !synth) return;
    const text = spokenText(note);
    synth.cancel();
    if (!text) return;
    const id = ++this.serial;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = Math.min(2, Math.max(0.8, rate));
    const end = () => {
      if (id === this.serial) this._speaking.set(false);
    };
    u.onend = end;
    u.onerror = end;
    this._speaking.set(true);
    synth.speak(u);
  }

  stop(): void {
    this.serial++;
    this.synth()?.cancel();
    this._speaking.set(false);
  }

  private synth(): SpeechSynthesis | undefined {
    return this.browser
      ? (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
      : undefined;
  }
}
