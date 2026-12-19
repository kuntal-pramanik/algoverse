import { DOCUMENT, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { readStored, store } from './storage';

export type Theme = 'dark' | 'light';
export const THEME_STORAGE_KEY = 'dsa-theme';
export const CONTRAST_STORAGE_KEY = 'dsa-contrast';
export const PALETTE_STORAGE_KEY = 'dsa-palette';

/**
 * Light/dark theme plus two viewing aids: high contrast and colour-blind safe state colours. The initial class is applied *before first paint* by the inline
 * script in `src/index.html` (same rule: stored choice, else the OS preference),
 * so there is no dark flash on refresh. This service then mirrors that state and
 * persists explicit user choices.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly _theme = signal<Theme>('dark');
  readonly theme = this._theme.asReadonly();

  private readonly _contrast = signal(false);
  /** Stronger text and borders (class `high-contrast` on <html>). */
  readonly highContrast = this._contrast.asReadonly();
  private readonly _safe = signal(false);
  /** State colours without red / green pairs (class `color-safe` on <html>). */
  readonly colorSafe = this._safe.asReadonly();

  /** Syncs with the class the boot script applied – call once in the browser. */
  init(): void {
    if (!this.browser) return;
    let stored: string | null;
    try {
      stored = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      stored = null;
    }
    const prefersLight =
      this.doc.defaultView?.matchMedia?.('(prefers-color-scheme: light)').matches ?? false;
    const theme: Theme =
      stored === 'light' || stored === 'dark' ? stored : prefersLight ? 'light' : 'dark';
    this.apply(theme, false);
    const contrast = readStored(CONTRAST_STORAGE_KEY);
    const prefersMore =
      this.doc.defaultView?.matchMedia?.('(prefers-contrast: more)').matches ?? false;
    this.setHighContrast(contrast ? contrast === 'high' : prefersMore, false);
    this.setColorSafe(readStored(PALETTE_STORAGE_KEY) === 'safe', false);
  }

  setHighContrast(on: boolean, persist = true): void {
    this._contrast.set(on);
    this.doc.documentElement.classList.toggle('high-contrast', on);
    if (this.browser && persist) store(CONTRAST_STORAGE_KEY, on ? 'high' : 'normal');
  }

  setColorSafe(on: boolean, persist = true): void {
    this._safe.set(on);
    this.doc.documentElement.classList.toggle('color-safe', on);
    if (this.browser && persist) store(PALETTE_STORAGE_KEY, on ? 'safe' : 'standard');
  }

  toggle(): void {
    this.apply(this._theme() === 'dark' ? 'light' : 'dark', true);
  }

  private apply(theme: Theme, persist: boolean): void {
    this._theme.set(theme);
    const root = this.doc.documentElement;
    root.classList.toggle('light', theme === 'light');
    root.style.colorScheme = theme;
    if (!this.browser || !persist) return;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* storage unavailable – keep in-memory value */
    }
  }
}
