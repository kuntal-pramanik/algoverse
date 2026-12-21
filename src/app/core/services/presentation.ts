import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/** Class on <html> while presenting; the shell and the visualizer page react to it in CSS. */
export const PRESENT_CLASS = 'presenting';

/** Presentation mode: full screen, larger text, only the animation and its explanation. */
@Injectable({ providedIn: 'root' })
export class PresentationService {
  private readonly doc = inject(DOCUMENT);
  private readonly _on = signal(false);
  readonly on = this._on.asReadonly();
  private listening = false;

  toggle(): void {
    if (this._on()) this.stop();
    else this.start();
  }

  start(): void {
    this.set(true);
    if (!this.listening) {
      this.listening = true;
      // Esc leaves full screen without a key event
      this.doc.addEventListener('fullscreenchange', () => {
        if (!this.doc.fullscreenElement) this.set(false);
      });
    }
    // full screen is a bonus: the mode also works in a normal window
    this.doc.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  stop(): void {
    this.set(false);
    if (this.doc.fullscreenElement) void this.doc.exitFullscreen?.().catch(() => undefined);
  }

  private set(on: boolean): void {
    this._on.set(on);
    this.doc.documentElement.classList.toggle(PRESENT_CLASS, on);
  }
}
