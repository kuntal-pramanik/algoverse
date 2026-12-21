import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

type AudioCtor = typeof AudioContext;

/**
 * Optional sound mode: short tones generated with the Web Audio API (no audio files, nothing
 * downloaded). The audio context is created lazily on the first tone after the user turns
 * sound on, so nothing runs during prerendering or before a user gesture. Session only.
 */
@Injectable({ providedIn: 'root' })
export class SoundService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private ctx: AudioContext | null = null;
  private readonly _enabled = signal(false);
  readonly enabled = this._enabled.asReadonly();

  /** Web Audio is available (browser only). */
  get supported(): boolean {
    return this.browser && !!this.ctor();
  }

  setEnabled(on: boolean): void {
    this._enabled.set(on && this.supported);
    if (on) void this.context()?.resume();
  }

  /** Plays a soft tone of `freq` Hz for `ms` milliseconds (ignored while sound is off). */
  tone(freq: number, ms = 90): void {
    if (!this._enabled()) return;
    const ctx = this.context();
    if (!ctx) return;
    const t = ctx.currentTime;
    const end = t + ms / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(Math.min(2000, Math.max(80, freq)), t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(end + 0.02);
  }

  private ctor(): AudioCtor | undefined {
    const w = globalThis as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
    return w.AudioContext ?? w.webkitAudioContext;
  }

  private context(): AudioContext | null {
    if (!this.supported) return null;
    if (!this.ctx) {
      const Ctor = this.ctor()!;
      this.ctx = new Ctor();
    }
    return this.ctx;
  }
}
